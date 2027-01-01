import { Readable } from "node:stream";
import { google } from "googleapis";
import { GoogleAuth } from "google-auth-library";
import { PROCEEDINGS_BOOK } from "@/constants/2027/proceedingsBook";

function getDriveClient() {
  const saKey = process.env.GOOGLE_SA_KEY;
  if (!saKey) {
    throw new Error("GOOGLE_SA_KEY is not set in environment variables");
  }

  let credentials;
  let raw = saKey.trim();

  // Strip surrounding single or double quotes added by some .env parsers
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    raw = raw.slice(1, -1).trim();
  }

  // Support base64-encoded SA key
  if (!raw.startsWith("{")) {
    try {
      const decoded = Buffer.from(raw, "base64").toString("utf-8");
      if (decoded.trim().startsWith("{")) {
        raw = decoded.trim();
      }
    } catch {
      // not base64, continue
    }
  }

  try {
    credentials = JSON.parse(raw);
  } catch {
    // Some env loaders escape literal \n inside the private_key; fix them
    try {
      credentials = JSON.parse(raw.replace(/\\n/g, "\n"));
    } catch {
      throw new Error(
        "GOOGLE_SA_KEY must be a valid JSON string or base64-encoded JSON",
      );
    }
  }

  const auth = new GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });

  return google.drive({ version: "v3", auth });
}

const FOLDER_TYPE = "application/vnd.google-apps.folder";

/** Every file in the certificates folder and in the category folders inside it. */
export async function listDriveCertificates(): Promise<
  { id: string; name: string }[]
> {
  const folderId = process.env.DRIVE_FOLDER_ID;
  if (!folderId) {
    throw new Error("DRIVE_FOLDER_ID is not set in environment variables");
  }

  const drive = getDriveClient();
  const items: { id: string; name: string }[] = [];
  const folders = [folderId];

  for (const folder of folders) {
    let pageToken: string | undefined;
    do {
      const res = await drive.files.list({
        q: `'${folder}' in parents and trashed = false`,
        fields: "nextPageToken, files(id, name, mimeType)",
        pageSize: 200,
        pageToken,
      });

      for (const file of res.data.files ?? []) {
        if (!file.id || !file.name) continue;
        if (file.mimeType === FOLDER_TYPE)
          folders.push(file.id); // visited later in this loop
        else items.push({ id: file.id, name: file.name });
      }
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
  }

  return items;
}

let book: { id: string | null; checkedAt: number } | undefined;

/**
 * Drive id of the proceedings PDF, found by its name in the certificates folder,
 * or null if it is not there. Drive is asked at most once a minute.
 */
export async function proceedingsFileId(): Promise<string | null> {
  if (book && Date.now() - book.checkedAt < 60_000) return book.id;
  try {
    const res = await getDriveClient().files.list({
      q: `'${process.env.DRIVE_FOLDER_ID}' in parents and name = '${PROCEEDINGS_BOOK.driveName}' and trashed = false`,
      orderBy: "modifiedTime desc", // two copies: the newest one
      fields: "files(id)",
      pageSize: 1,
    });
    book = { id: res.data.files?.[0]?.id ?? null, checkedAt: Date.now() };
    return book.id;
  } catch (err) {
    // Drive cannot be reached: keep the last answer, never break the page
    console.error("Error looking for the proceedings in Google Drive:", err);
    return book?.id ?? null;
  }
}

async function openDriveFile(fileId: string) {
  const drive = getDriveClient();
  const res = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "stream" },
  );

  return Readable.toWeb(
    res.data as Readable,
  ) as unknown as ReadableStream<Uint8Array>;
}

/** Passes a PDF on from Drive as a download; the Drive link is never shown. */
export async function sendDrivePdf(
  fileId: string,
  filename: string,
): Promise<Response> {
  try {
    const stream = await openDriveFile(fileId);

    return new Response(stream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (err) {
    console.error("Error opening PDF from Google Drive:", err);
    return new Response("File temporarily unavailable", { status: 502 });
  }
}
