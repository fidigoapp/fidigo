"use client";

import { useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { MerchantHistoryPage } from "@/features/dashboard/data/get-merchant-dashboard-data";

type Filters = { search: string; type: string; from: string; to: string };

export function MerchantHistory({ locale, pageData, filters }: {
  locale: "fr" | "ar-TN";
  pageData: MerchantHistoryPage;
  filters: Filters;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState(filters.search);
  const [type, setType] = useState(filters.type);
  const [from, setFrom] = useState(filters.from);
  const [to, setTo] = useState(filters.to);
  const fr = locale === "fr";

  function navigate(nextPage: number) {
    const params = new URLSearchParams(window.location.search);
    params.set("historyPage", String(nextPage));
    router.push(pathname + "?" + params.toString());
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams(window.location.search);
    const values: Record<string, string> = {
      historySearch: search.trim(),
      historyType: type,
      historyFrom: from,
      historyTo: to,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.set("historyPage", "1");
    router.push(pathname + "?" + params.toString());
  }

  const totalPages = Math.max(1, Math.ceil(pageData.total / pageData.pageSize));

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <Card>
        <CardContent className="p-4">
          <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-12 xl:items-end">
            <Input className="xl:col-span-4" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={fr ? "Client : nom ou téléphone" : "الحريف: الاسم أو الهاتف"} aria-label={fr ? "Rechercher un client" : "لوّج على حريف"} />
            <select value={type} onChange={(event) => setType(event.target.value)} aria-label={fr ? "Type d'opération" : "نوع العملية"} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm xl:col-span-3">
              <option value="">{fr ? "Toutes les opérations" : "كل العمليات"}</option>
              <option value="earn_points">{fr ? "Points crédités" : "نقاط مضافة"}</option>
              <option value="earn_stamp">{fr ? "Tampons ajoutés" : "طوابع مضافة"}</option>
              <option value="redeem">{fr ? "Récompenses utilisées" : "مكافآت مستعملة"}</option>
              <option value="adjustment">{fr ? "Ajustements" : "تعديلات"}</option>
            </select>
            <label className="min-w-0 text-xs text-muted-foreground xl:col-span-2">{fr ? "Du" : "من"}
              <Input className="mt-1" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label className="min-w-0 text-xs text-muted-foreground xl:col-span-2">{fr ? "Au" : "إلى"}
              <Input className="mt-1" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
            </label>
            <Button type="submit" className="w-full self-end xl:col-span-1">{fr ? "Filtrer" : "تصفية"}</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {pageData.items.length === 0 ? (
            <p className="p-8 text-center text-sm text-secondary-text">{fr ? "Aucune opération ne correspond à ces filtres." : "ما فماش عمليات مطابقة للتصفية."}</p>
          ) : (
            <Table className="w-full table-fixed">
              <TableHeader><TableRow><TableHead className="w-[34%]">{fr ? "Client" : "الحريف"}</TableHead><TableHead className="w-[33%]">{fr ? "Opération" : "العملية"}</TableHead><TableHead className="w-[33%]">{fr ? "Date" : "التاريخ"}</TableHead></TableRow></TableHeader>
              <TableBody>
                {pageData.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell><p className="font-medium">{item.customerName}</p>{item.customerPhone ? <p dir="ltr" className="text-xs text-secondary-text">{item.customerPhone}</p> : null}</TableCell>
                    <TableCell><p className="font-medium">{item.action}</p><p className="text-xs text-secondary-text">{item.detail}</p></TableCell>
                    <TableCell className="whitespace-nowrap text-secondary-text">{item.date}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
            <p className="text-xs text-muted-foreground">
              {pageData.total === 0 ? (fr ? "Aucune opération" : "ما فماش عمليات") : `${(pageData.page - 1) * pageData.pageSize + 1}–${Math.min(pageData.page * pageData.pageSize, pageData.total)} / ${pageData.total}`}
            </p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" disabled={pageData.page <= 1} onClick={() => navigate(pageData.page - 1)}>{fr ? "Précédent" : "السابق"}</Button>
              <Button type="button" size="sm" variant="outline" disabled={pageData.page >= totalPages} onClick={() => navigate(pageData.page + 1)}>{fr ? "Suivant" : "التالي"}</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
