import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Forno & Mesa — Delivery, Cardápio & Gestão",
    short_name: "Forno & Mesa",
    description:
      "Padaria artesanal, cafeteria e bistrô. Peça delivery, reserve sua mesa ou acompanhe seu pedido em tempo real.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#B8401E",
    lang: "pt-BR",
    shortcuts: [
      { name: "Cardápio & Delivery", short_name: "Delivery", url: "/" },
      { name: "Reservas", short_name: "Reservas", url: "/reservas" },
      { name: "Encomendas", short_name: "Bolos", url: "/encomendas" },
      { name: "Minha Conta", short_name: "Conta", url: "/conta" },
    ],
  };
}
