import ProceedingsBook from "@/components/2027/proceedings/ProceedingsBook";
import { proceedingsFileId } from "@/lib/drive";

// Checked again at most once a minute, so the download appears soon after the
// PDF is put in Drive
export const revalidate = 60;

export default async function ProceedingsPage() {
  return <ProceedingsBook downloadReady={(await proceedingsFileId()) !== null} />;
}
