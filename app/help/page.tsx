import type { Metadata } from "next";
import HelpCards from "./HelpCards";

export const metadata: Metadata = {
  title: "Help card",
  description: "Large-text phrase cards in English and Hindi for Deaf and hard-of-hearing people to show in an emergency or everyday situation.",
};

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-10">
      <h1 className="text-[2.8rem] font-bold tracking-[-0.025em]">Help card</h1>
      <p className="mt-3 max-w-[40rem] text-lg text-slate">
        Tap a card to fill the screen with it, then show it to someone. Each card is in English and Hindi and can be read
        aloud. This page works without the camera.
      </p>
      <p className="mt-4 rounded-2xl border-2 border-sindoor bg-white px-5 py-4 text-neel">
        In an emergency in India, the number is <strong className="font-display text-xl">112</strong>. You can also ask
        for help without speaking through the 112 India app.
      </p>
      <HelpCards />
    </div>
  );
}
