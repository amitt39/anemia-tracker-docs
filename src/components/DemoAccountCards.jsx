import { useState } from "react";

async function copyText(value) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Try the textarea fallback for browsers that expose but deny the API.
    }
  }

  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();

  try {
    if (!document.execCommand("copy")) {
      throw new Error("Copy command failed");
    }
  } finally {
    document.body.removeChild(field);
  }
}

function CopyField({ label, value }) {
  const [status, setStatus] = useState("idle");

  async function handleCopy() {
    try {
      await copyText(value);
      setStatus("copied");
    } catch {
      setStatus("error");
    }

    window.setTimeout(() => setStatus("idle"), 1800);
  }

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-[7px] border border-[#e4d9d8] bg-[#fcf9f4] px-3 py-2">
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-[#74636a]">{label}</span>
        <span className="block break-all font-mono text-sm leading-6 text-[#1c1c19]">
          {value}
        </span>
      </div>
      <button
        aria-label={`Copy ${label.toLowerCase()}`}
        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-[6px] border border-[#d5c2c7] px-2.5 text-xs font-semibold text-[#59253e] transition-colors hover:bg-[#ffd9e1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#97425d]"
        onClick={handleCopy}
        type="button"
      >
        {status === "copied" ? "Copied" : status === "error" ? "Try again" : "Copy"}
      </button>
    </div>
  );
}

function accountFields(account) {
  return [
    account.email && { label: "Email", value: account.email },
    account.password && { label: "Password", value: account.password },
    account.phone_number && { label: "Phone", value: account.phone_number },
    account.otp && { label: "Demo OTP", value: account.otp },
  ].filter(Boolean);
}

export default function DemoAccountCards({ accounts }) {
  if (!Array.isArray(accounts) || accounts.length === 0) {
    return null;
  }

  return (
    <div className="my-6 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      {accounts.map((account) => (
        <section
          className="min-w-0 rounded-[10px] border border-[#d5c2c7] bg-[#f6f3ee] p-4 sm:p-5"
          key={account.role}
        >
          <h3 className="mb-3 mt-0 text-lg font-semibold text-[#59253e]">
            {account.role}
          </h3>
          <div className="space-y-2">
            {accountFields(account).map((field) => (
              <CopyField key={field.label} label={field.label} value={field.value} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
