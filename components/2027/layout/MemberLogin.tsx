"use client";

import { useEffect, useState } from "react";

/**
 * Quiet way in for staff, in the footer's small print. Shown only while the
 * "Member Login" switch in the admin panel is on.
 */
const MemberLogin = () => {
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/member-link")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active) setHref(data?.href ?? null);
      })
      .catch(() => {}); // stays hidden
    return () => {
      active = false;
    };
  }, []);

  if (!href) return null;

  return (
    <>
      <span aria-hidden> · </span>
      {/* Full page load, so the sign-in opens at the top of the page */}
      <a
        href={href}
        rel="nofollow"
        className="py-2 hover:text-paper focus-visible:text-paper transition-colors duration-150"
      >
        Member Login
      </a>
    </>
  );
};

export default MemberLogin;
