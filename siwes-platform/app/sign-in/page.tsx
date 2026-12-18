import type { Metadata } from "next";
import AuthScreen from "../auth-screen";

export const metadata: Metadata = {
  title: "Sample workspaces | SIWIT app",
  robots: { index: false },
};

export default function SignInPage() { return <AuthScreen mode="sign-in" />; }
