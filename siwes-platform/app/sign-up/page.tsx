import type { Metadata } from "next";
import AuthScreen from "../auth-screen";

export const metadata: Metadata = {
  title: "Register a sample organisation | SIWIT app",
  robots: { index: false },
};

export default function SignUpPage() { return <AuthScreen mode="sign-up" />; }
