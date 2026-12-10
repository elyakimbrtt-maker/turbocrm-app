"use client";

import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import { ESPECIFICACOES_SUGERIDAS, type Especificacao } from "@/lib/catalogo/especificacoes";

const SUGERIDAS: readonly string[] = ESPECIFICACOES_SUGERIDAS;

/** Ano, km, cor… em branco para preencher, e mais o que a loja quiser criar. */
export function FichaTecnica({
  valor,
  onChange,
  desabilitado,
}: {
  valor: Especificacao[];
  onChange: (v: Especificacao[]) => void;
  desabilitado?: boolean;
}) {
  const t = useT();
  const mudar = (i: number, novo: Partial<Especificacao>) =>
    onChange(valor.map((e, j) => (j === i ? { ...e, ...novo } : e)));

  return (
    <fieldset className="mt-4" data-testid="ficha-tecnica">
      <legend className="text-sm font-medium">{t("Ficha técnica")}</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {valor.map((e, i) =>
          SUGERIDAS.includes(e.rotulo) ? (
            <label key={e.rotulo} className="text-xs text-muted-foreground">
              {t(e.rotulo)}
              <Input
                value={e.valor}
                onChange={(ev) => mudar(i, { valor: ev.target.value })}
                maxLength={120}
                disabled={desabilitado}
                className="mt-1 text-text"
                data-testid={`ficha-${e.rotulo}`}
              />
            </label>
          ) : (
            <div key={i} className="col-span-2 flex gap-2">
              <Input
                value={e.rotulo}
                onChange={(ev) => mudar(i, { rotulo: ev.target.value })}
                placeholder={t("Característica")}
                aria-label={t("Característica")}
                maxLength={40}
                disabled={desabilitado}
              />
              <Input
                value={e.valor}
                onChange={(ev) => mudar(i, { valor: ev.target.value })}
                placeholder={t("Valor")}
                aria-label={t("Valor")}
                maxLength={120}
                disabled={desabilitado}
              />
            </div>
          ),
        )}
      </div>
      {!desabilitado && valor.length < 20 ? (
        <button
          type="button"
          onClick={() => onChange([...valor, { rotulo: "", valor: "" }])}
          className="mt-2 text-xs text-muted-foreground underline underline-offset-4 hover:text-text"
        >
          {t("Adicionar característica")}
        </button>
      ) : null}
    </fieldset>
  );
}
