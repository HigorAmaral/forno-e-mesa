import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Forno & Mesa — Delivery, Cardápio & Gestão",
    short_name: "Forno & Mesa",
    description:
      "Padaria artesanal, cafeteria e bistrô. Peça delivery, encomende bolos personalizados ou acompanhe seu pedido em tempo real.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F5F5",
    theme_color: "#C83226",
    lang: "pt-BR",
    icons: [
      {
        src: "/images/brand/logo-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/images/brand/logo-forno-e-mesa.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    shortcuts: [
      { name: "Cardápio & Delivery", short_name: "Delivery", url: "/" },
      { name: "PDV Balcão (Offline)", short_name: "PDV", url: "/admin/pdv" },
      { name: "Encomendas", short_name: "Bolos", url: "/encomendas" },
      { name: "Minha Conta", short_name: "Conta", url: "/conta" },
    ],
  };
}
