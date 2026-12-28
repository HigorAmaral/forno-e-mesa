import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ cep: string }> },
) {
  const { cep } = await context.params;
  const digits = cep.replace(/\D/g, "");
  if (digits.length !== 8) {
    return NextResponse.json({ error: "CEP deve conter 8 dígitos." }, { status: 400 });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: controller.signal,
      cache: "force-cache",
    });
    clearTimeout(timer);
    if (!res.ok) {
      return NextResponse.json({ error: "Serviço de CEP indisponível." }, { status: 502 });
    }
    const json = (await res.json()) as {
      erro?: boolean;
      cep?: string;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
      complemento?: string;
    };
    if (json.erro) {
      return NextResponse.json({ error: "CEP não encontrado." }, { status: 404 });
    }
    return NextResponse.json({
      zipCode: json.cep ?? digits,
      street: json.logradouro ?? "",
      neighborhood: json.bairro ?? "",
      city: json.localidade ?? "",
      state: json.uf ?? "",
      complement: json.complemento ?? "",
    });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível consultar o CEP automaticamente. Preencha o endereço manualmente." },
      { status: 502 },
    );
  }
}
