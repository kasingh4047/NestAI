import { Outlet } from "react-router-dom";
import { Logo } from "../components/Logo";
import { RoomIllustration } from "../components/illustrations/RoomIllustration";

/** Split-screen layout for login, registration and password recovery (no sidebar). */
export default function AuthLayout() {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-beige p-6 lg:block">
        <div className="relative flex h-full flex-col overflow-hidden rounded-[28px] bg-sand">
          {/* Illustration sits at the bottom at its natural proportions, under the headline. */}
          <div className="absolute inset-x-0 bottom-0 aspect-[400/250]">
            <RoomIllustration variant="living" tint="#E7E1D6" label="Modern living room illustration" />
          </div>
          <div className="relative p-10 xl:p-12">
            <Logo />
            <p className="mt-12 text-xs font-bold uppercase tracking-[0.18em] text-gold">Design your space</p>
            <h2 className="mt-3 max-w-md font-display text-4xl leading-[1.1] text-forest xl:text-5xl">A home that feels beautifully yours.</h2>
            <p className="mt-4 max-w-sm text-[15px] text-charcoal/70">AI-powered ideas. Thoughtful materials. Clear budgets.</p>
          </div>
        </div>
      </aside>
      <main className="flex min-h-screen flex-col px-5 py-8 sm:px-10 lg:px-16">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-10 animate-fade-in">
          <Outlet />
        </div>
        <p className="text-center text-xs text-muted">© {new Date().getFullYear()} NestAI. All rights reserved.</p>
      </main>
    </div>
  );
}
