"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { odhlasitAdmin } from "@/app/admin/actions";

/** Maže stejnou admin session jako městská BRÁNA. */
export function NaKoleAdminOdhlaseni() {
  const router = useRouter();
  const [probiha, setProbiha] = useState(false);

  const handleOdhlaseni = async () => {
    setProbiha(true);
    try {
      await odhlasitAdmin();
      router.refresh();
    } finally {
      setProbiha(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleOdhlaseni}
      disabled={probiha}
      className="odkaz-jemny inline-flex min-h-11 items-center text-sm"
    >
      odhlásit se
    </button>
  );
}
