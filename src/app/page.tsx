import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import { whatsappLink } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Manager My Store · Gestão para restaurantes, bares e lanchonetes",
  description:
    "Pedidos, mesas, modo garçom, cardápio digital com delivery, caixa e relatórios em um só lugar para o seu estabelecimento.",
};

const features = [
  {
    icon: "receipt_long",
    title: "Pedidos em tempo real",
    text: "Salão, cardápio digital e delivery chegam no mesmo quadro, do pedido novo ao fechamento.",
  },
  {
    icon: "room_service",
    title: "Modo garçom no celular",
    text: "O garçom abre a comanda na mesa, lança itens com variações e observações e envia na hora.",
  },
  {
    icon: "table_restaurant",
    title: "Mesas e comandas",
    text: "Veja quais mesas estão livres, ocupadas ou prontas para fechar, com o valor de cada comanda.",
  },
  {
    icon: "qr_code_2",
    title: "Cardápio digital e delivery",
    text: "Seu cliente pede pelo link da loja, escolhe a forma de pagamento e acompanha o status do pedido.",
  },
  {
    icon: "point_of_sale",
    title: "Caixa do dia",
    text: "Cada conta fechada entra no caixa com a forma de pagamento. Saldo, entradas e saídas por dia.",
  },
  {
    icon: "bar_chart",
    title: "Relatórios de vendas e custos",
    text: "Saiba o que mais sai, quanto custou o que foi vendido e qual foi o lucro bruto do período.",
  },
  {
    icon: "inventory_2",
    title: "Cardápio e estoque",
    text: "Produtos com variações, adicionais e preço de custo. O estoque baixa sozinho a cada venda.",
  },
  {
    icon: "badge",
    title: "Equipe com permissões",
    text: "Garçom, caixa e administradores, cada um vendo só o que precisa para trabalhar.",
  },
];

const steps = [
  {
    title: "Fale com a gente",
    text: "Conte como funciona o seu estabelecimento pelo WhatsApp.",
  },
  {
    title: "Sua loja é criada",
    text: "Liberamos o acesso do proprietário com e-mail e senha.",
  },
  {
    title: "Cadastre e comece",
    text: "Monte o cardápio, as mesas e a equipe e comece a atender.",
  },
];

export default function Home() {
  const whatsapp = whatsappLink();

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-on-surface">
      <header className="sticky top-0 z-40 border-b border-outline-variant/20 bg-surface/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-margin-mobile md:px-margin">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-on-primary">
              <Icon name="storefront" />
            </span>
            <span className="text-headline-sm font-semibold tracking-tight">Manager My Store</span>
          </Link>
          <nav className="flex items-center gap-2">
            <a
              href="#recursos"
              className="hidden h-9 items-center px-3 text-body-compact font-medium text-on-surface-variant hover:text-on-surface md:inline-flex"
            >
              Recursos
            </a>
            <a
              href="#como-funciona"
              className="hidden h-9 items-center px-3 text-body-compact font-medium text-on-surface-variant hover:text-on-surface md:inline-flex"
            >
              Como funciona
            </a>
            <Link
              href="/entrar"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-body-compact font-semibold text-on-primary hover:bg-primary-container"
            >
              <Icon name="login" />
              Entrar
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 right-[-10%] size-[36rem] rounded-full bg-primary-fixed/60 blur-3xl"
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-margin-mobile py-16 md:px-margin lg:grid-cols-2 lg:py-24">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary-fixed/50 px-3 py-1 text-label-regular font-medium text-on-primary-fixed-variant">
                <Icon name="restaurant" className="text-[16px]!" />
                Para restaurantes, bares, lanchonetes e espetarias
              </span>
              <h1 className="mt-5 text-[2.25rem] leading-[1.1] font-bold tracking-tight text-on-surface sm:text-[3rem]">
                Do pedido ao caixa, seu estabelecimento em <span className="text-primary">um só lugar</span>.
              </h1>
              <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-on-surface-variant">
                O Manager My Store organiza o salão, o garçom, o cardápio digital, o delivery e o caixa. Menos papel e
                anotação perdida, mais controle sobre o que vende e quanto sobra no fim do dia.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/entrar"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-body-medium font-semibold text-on-primary shadow-sm hover:bg-primary-container"
                >
                  <Icon name="login" />
                  Entrar na plataforma
                </Link>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1f9d55] px-6 text-body-medium font-semibold text-white shadow-sm hover:bg-[#188a49]"
                >
                  <Icon name="chat" />
                  Quero conhecer
                </a>
              </div>
              <p className="mt-3 text-label-regular text-outline">
                Já é cliente? Entre com o e-mail da sua loja. Ainda não? Chame no WhatsApp.
              </p>
            </div>

            <PanelPreview />
          </div>
        </section>

        {/* Recursos */}
        <section id="recursos" className="scroll-mt-16 border-t border-outline-variant/20 bg-surface-container-lowest">
          <div className="mx-auto max-w-6xl px-margin-mobile py-16 md:px-margin lg:py-20">
            <div className="max-w-2xl">
              <p className="text-label-regular font-semibold tracking-wider text-primary uppercase">O que você ganha</p>
              <h2 className="mt-2 text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
                Tudo o que a operação precisa, conectado
              </h2>
              <p className="mt-3 text-body-default text-on-surface-variant">
                O pedido que o garçom lança aparece no painel, baixa o estoque e, quando a conta fecha, entra no caixa e
                nos relatórios. Sem digitar a mesma coisa duas vezes.
              </p>
            </div>
            <ul className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {features.map((feature) => (
                <li
                  key={feature.title}
                  className="rounded-2xl border border-outline-variant/30 bg-surface p-5 transition-shadow hover:shadow-md"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary-fixed text-on-primary-fixed-variant">
                    <Icon name={feature.icon} className="text-[22px]!" />
                  </span>
                  <h3 className="mt-4 text-headline-sm font-semibold text-on-surface">{feature.title}</h3>
                  <p className="mt-1.5 text-body-compact leading-relaxed text-on-surface-variant">{feature.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-margin-mobile py-16 md:px-margin lg:py-20">
            <div className="max-w-2xl">
              <p className="text-label-regular font-semibold tracking-wider text-primary uppercase">Como funciona</p>
              <h2 className="mt-2 text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
                Em poucos passos sua loja está no ar
              </h2>
            </div>
            <ol className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title} className="relative rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-6">
                  <span className="flex size-9 items-center justify-center rounded-full bg-primary text-body-medium font-bold text-on-primary">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-headline-sm font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-body-compact text-on-surface-variant">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Chamada final */}
        <section className="px-margin-mobile pb-16 md:px-margin lg:pb-24">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 rounded-3xl bg-inverse-surface p-8 text-inverse-on-surface md:flex-row md:items-center md:p-12">
            <div className="max-w-xl">
              <h2 className="text-[1.75rem] leading-tight font-bold tracking-tight">Vamos colocar sua loja na plataforma?</h2>
              <p className="mt-2 text-body-default text-inverse-on-surface/80">
                Chame no WhatsApp e tire suas dúvidas. Se você já faz parte, é só entrar.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1f9d55] px-6 text-body-medium font-semibold text-white hover:bg-[#188a49]"
              >
                <Icon name="chat" />
                Falar no WhatsApp
              </a>
              <Link
                href="/entrar"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-inverse-on-surface/30 px-6 text-body-medium font-semibold text-inverse-on-surface hover:bg-white/10"
              >
                Já sou cliente
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline-variant/20">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-margin-mobile py-6 text-label-regular text-outline sm:flex-row md:px-margin">
          <span>© Manager My Store</span>
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hover:text-on-surface">
            Contato: (69) 99946-2554
          </a>
        </div>
      </footer>
    </div>
  );
}

/** Prévia ilustrativa do painel (só HTML, sem dados reais). */
function PanelPreview() {
  const columns = [
    {
      title: "Novos",
      tone: "bg-amber-400",
      cards: [
        { place: "Mesa 4", items: "2x Espetinho completo · 1x Coca lata", total: "R$ 38,00" },
        { place: "Delivery", items: "1x Jantinha · 1x Suco", total: "R$ 32,50" },
      ],
    },
    {
      title: "Em preparo",
      tone: "bg-sky-500",
      cards: [{ place: "Mesa 1", items: "3x Espetinho de carne · 2x Skol", total: "R$ 51,00" }],
    },
    {
      title: "Prontos",
      tone: "bg-emerald-500",
      cards: [{ place: "Catálogo", items: "2x Pastel · 1x Guaraná", total: "R$ 24,00" }],
    },
  ];

  return (
    <div aria-hidden="true" className="relative mb-10 lg:mb-0">
      <div className="rounded-3xl border border-outline-variant/30 bg-surface-container-lowest p-4 shadow-xl shadow-primary/5 sm:p-5">
        <div className="flex items-center justify-between border-b border-outline-variant/20 pb-3">
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-emerald-500" />
            <span className="text-body-compact font-semibold">Pedidos</span>
          </div>
          <span className="text-label-micro text-outline">ao vivo</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {columns.map((column) => (
            <div key={column.title} className="rounded-xl bg-surface-container-low/70 p-2">
              <div className="mb-2 flex items-center gap-1.5 px-0.5">
                <span className={`size-1.5 rounded-full ${column.tone}`} />
                <span className="text-label-micro font-semibold text-on-surface">{column.title}</span>
              </div>
              <div className="grid gap-2">
                {column.cards.map((card) => (
                  <div key={card.place} className="rounded-lg border border-outline-variant/30 bg-surface-container-lowest p-2">
                    <p className="text-label-micro font-semibold text-on-surface">{card.place}</p>
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-on-surface-variant">{card.items}</p>
                    <p className="mt-1 text-label-micro font-semibold text-primary">{card.total}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute -right-3 -bottom-10 w-52 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-4 shadow-lg sm:-right-6">
        <p className="text-label-micro font-medium text-outline">Vendas de hoje</p>
        <p className="mt-1 text-metric-headline font-bold text-on-surface">R$ 1.284,00</p>
        <div className="mt-2 flex gap-1">
          <span className="h-1.5 flex-[5] rounded-full bg-primary" />
          <span className="h-1.5 flex-[3] rounded-full bg-secondary-container" />
          <span className="h-1.5 flex-[2] rounded-full bg-tertiary-container" />
        </div>
        <p className="mt-1.5 text-[10px] text-outline">Pix · Dinheiro · Cartão</p>
      </div>
    </div>
  );
}
