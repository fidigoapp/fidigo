import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Ellipsis,
  Plus,
  Search,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MerchantShell } from "@/components/merchant-shell";
import { PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableCaption,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const metrics = [
  {
    label: "Membres actifs",
    value: "12 840",
    currency: undefined,
    change: "+12,8 %",
    direction: "up",
    detail: "par rapport au mois dernier",
    icon: UsersRound,
  },
  {
    label: "Visites ce mois",
    value: "8 246",
    currency: undefined,
    change: "+8,2 %",
    direction: "up",
    detail: "par rapport au mois dernier",
    icon: ArrowUpRight,
  },
  {
    label: "Récompenses utilisées",
    value: "1 248",
    currency: undefined,
    change: "+4,6 %",
    direction: "up",
    detail: "par rapport au mois dernier",
    icon: Plus,
  },
  {
    label: "Chiffre d’affaires",
    value: "48 260",
    currency: "TND",
    change: "-2,1 %",
    direction: "down",
    detail: "par rapport au mois dernier",
    icon: ArrowDownRight,
  },
] as const;

const activity = [
  {
    initials: "SB",
    name: "Sarra Ben Salem",
    phone: "+216 22 345 678",
    action: "A utilisé une récompense",
    reward: "Café offert",
    time: "Il y a 12 min",
    status: "Validée",
  },
  {
    initials: "YM",
    name: "Youssef Mabrouk",
    phone: "+216 98 765 432",
    action: "A rejoint le programme",
    reward: "Nouveau membre",
    time: "Il y a 38 min",
    status: "Nouveau",
  },
  {
    initials: "NH",
    name: "Nour Hadj",
    phone: "+216 55 123 456",
    action: "A gagné des points",
    reward: "+25 points",
    time: "Il y a 1 h",
    status: "Validée",
  },
] as const;

const chartBars = [
  { label: "Lun", height: "43%" },
  { label: "Mar", height: "62%" },
  { label: "Mer", height: "51%" },
  { label: "Jeu", height: "74%" },
  { label: "Ven", height: "64%" },
  { label: "Sam", height: "92%" },
  { label: "Dim", height: "78%" },
] as const;

export default function Home() {
  return (
    <MerchantShell>
      <div className="space-y-7" id="overview">
        <PageHeader
          description="Retrouvez les chiffres clés de votre programme de fidélité."
          eyebrow="Votre activité"
          title="Vue d’ensemble"
          actions={
            <>
              <Button variant="outline">
                <Download aria-hidden="true" />
                <span>Exporter</span>
              </Button>
              <Button>
                <Plus aria-hidden="true" />
                <span>Ajouter un membre</span>
              </Button>
            </>
          }
        />

        <section aria-label="Indicateurs clés" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(({ label, value, currency, change, direction, detail, icon: Icon }) => (
            <Card className="min-w-0" key={label}>
              <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 pb-2">
                <CardDescription>{label}</CardDescription>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-container text-primary">
                  <Icon aria-hidden="true" className="size-[18px]" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="flex items-baseline gap-2 font-heading text-[28px] leading-none font-semibold tracking-tight">
                  {currency ? (
                    <span className="font-mono text-[11px] font-medium text-secondary-text">
                      {currency}
                    </span>
                  ) : null}
                  <span
                    className={
                      currency
                        ? "font-mono text-[27px] font-medium"
                        : "font-heading"
                    }
                  >
                    {value}
                  </span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span
                    className={
                      direction === "up"
                        ? "font-medium text-success"
                        : "font-medium text-error"
                    }
                  >
                    {change}
                  </span>
                  <span className="text-secondary-text">{detail}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>

        <section aria-label="Activité et fidélité" className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-4">
              <div className="space-y-2">
                <CardTitle>Activité des membres</CardTitle>
                <CardDescription>Visites enregistrées cette semaine</CardDescription>
              </div>
              <Button aria-label="Plus d’options" size="icon" variant="ghost">
                <Ellipsis aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent>
              <div
                aria-label="Visites par jour : lundi 43 %, mardi 62 %, mercredi 51 %, jeudi 74 %, vendredi 64 %, samedi 92 %, dimanche 78 %"
                className="grid h-52 grid-cols-7 items-end gap-3 border-b border-border pb-3 sm:gap-5"
                role="img"
              >
                {chartBars.map(({ label, height }) => (
                  <div className="flex h-full flex-col items-center justify-end gap-2" key={label}>
                    <div className="flex h-full w-full items-end">
                      <div
                        className="w-full rounded-t-md bg-accent/85 transition-colors hover:bg-primary"
                        style={{ height }}
                      />
                    </div>
                    <span className="text-xs text-secondary-text">{label}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-secondary-text">
                <span>01 déc. – 07 déc.</span>
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
                  Visites
                </span>
              </div>
            </CardContent>
          </Card>

          <Card id="rewards">
            <CardHeader>
              <CardTitle>Votre programme</CardTitle>
              <CardDescription>Un aperçu de la fidélité client</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-[12px] bg-primary p-5 text-primary-foreground">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-white/75">Membres inscrits</p>
                    <p className="mt-2 font-heading text-3xl font-semibold">12 840</p>
                  </div>
                  <UsersRound aria-hidden="true" className="size-5 text-white/75" />
                </div>
                <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full w-[72%] rounded-full bg-white" />
                </div>
                <p className="mt-2 text-xs text-white/75">72 % de votre objectif mensuel</p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Programme actif</p>
                  <p className="mt-1 text-xs text-secondary-text">Carte à tampons · 10 visites</p>
                </div>
                <Badge variant="success">En cours</Badge>
              </div>
              <a
                className="inline-flex text-sm font-medium text-accent underline-offset-4 hover:underline"
                href="#settings"
              >
                Gérer le programme
                <ArrowUpRight aria-hidden="true" className="ms-1 size-4" />
              </a>
            </CardContent>
          </Card>
        </section>

        <Card id="members">
          <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <CardTitle>Activité récente</CardTitle>
              <CardDescription>Les dernières interactions avec votre programme</CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative w-full sm:w-64">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-secondary-text"
                />
                <Input
                  aria-label="Rechercher une activité"
                  className="ps-9"
                  placeholder="Rechercher"
                  type="search"
                />
              </label>
              <Button variant="outline">Voir toute l’activité</Button>
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <Table>
              <TableCaption className="sr-only">
                Dernières interactions des membres
              </TableCaption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Membre</TableHead>
                  <TableHead className="hidden md:table-cell">Activité</TableHead>
                  <TableHead>Récompense</TableHead>
                  <TableHead className="hidden sm:table-cell">Date</TableHead>
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activity.map((item) => (
                  <TableRow key={item.phone}>
                    <TableCell>
                      <div className="flex min-w-40 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-container text-xs font-semibold text-primary">
                          {item.initials}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{item.name}</span>
                          <span className="mt-1 block font-mono text-[11px] text-secondary-text">
                            {item.phone}
                          </span>
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-secondary-text md:table-cell">
                      {item.action}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{item.reward}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-secondary-text sm:table-cell">
                      {item.time}
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.status === "Validée" ? "success" : "default"}>
                        {item.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

      </div>
    </MerchantShell>
  );
}
