"use client";

import { useEffect, useState } from "react";
import { fileInputClass } from "@/components/ui";

/** Campo de imagem com pré-visualização do arquivo escolhido. */
export function ImageInput({ currentUrl, error }: { currentUrl?: string | null; error?: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [tooBig, setTooBig] = useState(false);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const shown = preview ?? currentUrl;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="image" className="text-sm font-medium text-zinc-700">
        Imagem de capa
      </label>
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt="Pré-visualização da capa" className="aspect-[2/1] w-full rounded-lg bg-zinc-100 object-cover" />
      ) : (
        <div className="flex aspect-[2/1] w-full items-center justify-center rounded-lg bg-zinc-100 text-sm text-zinc-500">
          Sem imagem
        </div>
      )}
      <input
        id="image"
        type="file"
        name="image"
        accept="image/jpeg,image/png,image/webp"
        className={fileInputClass}
        aria-describedby="image-hint"
        onChange={(e) => {
          const file = e.target.files?.[0];
          setTooBig(Boolean(file && file.size > 5 * 1024 * 1024));
          setPreview(file ? URL.createObjectURL(file) : null);
        }}
      />
      {tooBig || error ? (
        <span className="text-xs font-medium text-red-600">{error ?? "Imagem maior que 5 MB. Escolha outra."}</span>
      ) : (
        <span id="image-hint" className="text-xs text-zinc-500">
          JPG, PNG ou WEBP até 5 MB. Formato horizontal 2:1 (ex.: 1600x800).
        </span>
      )}
    </div>
  );
}
