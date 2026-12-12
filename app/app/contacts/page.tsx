import type { Metadata } from "next";
import { BotoesDaSala } from "@/components/turbocrm/BotoesDaSala";
import { ContactsListClient } from "./_client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contatos" };

export default function ContactsPage() {
  return (
    <>
      <BotoesDaSala className="mb-4" />
      <ContactsListClient />
    </>
  );
}
