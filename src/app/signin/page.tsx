import { Suspense } from "react";
import { registrationOpen } from "@/lib/opportunities/register";
import { SignIn } from "./SignIn";

export default function SignInPage() {
  return <Suspense><SignIn canRegister={registrationOpen()} /></Suspense>;
}
