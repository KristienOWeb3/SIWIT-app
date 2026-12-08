import type { Metadata } from "next";
import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import AccountShell from "../../account-shell";

export const metadata: Metadata = {
  title: "Sign in | SIWIT app",
  description: "Sign in to SIWIT with a code sent to your email.",
};

const appearance = {
  variables: {
    colorPrimary: "#d90429",
    colorText: "#0a0a0a",
    colorTextSecondary: "#525252",
    borderRadius: "12px",
    fontFamily: "inherit",
  },
  elements: {
    cardBox: { boxShadow: "none", border: "1px solid #e5e5e5", width: "100%" },
    rootBox: { width: "100%" },
  },
};

export default function AccountSignInPage() {
  return <AccountShell>
    <div className="account-card">
      <span className="site-overline">Your SIWIT account</span>
      <h1>Sign in</h1>
      <p>Enter the email your school, employer or the SIWIT team registered. We&apos;ll send a code to it. No password needed.</p>
      <SignIn
        routing="path"
        path="/account/sign-in"
        withSignUp
        fallbackRedirectUrl="/account"
        signUpFallbackRedirectUrl="/account"
        appearance={appearance}
      />
      <p className="account-note">Just looking around? <Link href="/sign-in">Open the sample workspaces</Link> instead.</p>
    </div>
  </AccountShell>;
}
