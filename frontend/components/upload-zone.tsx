"use client";

import { CloudUpload, LoaderCircle, Upload } from "lucide-react";
import { useState } from "react";

type UploadZoneProps = {
  busy: boolean;
  onFiles: (files: File[]) => void;
};

export function UploadZone({ busy, onFiles }: UploadZoneProps) {
  const [dragging, setDragging] = useState(false);
  const selectFiles = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((file) => file.name.toLowerCase().endsWith(".xml"));
    if (files.length) onFiles(files);
  };

  return (
    <section
      className={dragging ? "upload-zone dragging" : "upload-zone"}
      aria-label="Upload de XML da NF-e"
      onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => { if (event.currentTarget === event.target) setDragging(false); }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        selectFiles(event.dataTransfer.files);
      }}
    >
      <div className="upload-copy">
        <CloudUpload size={34} strokeWidth={1.8} />
        <div>
          <strong>{busy ? "Processando os XMLs..." : "Arraste os XMLs da NF-e"}</strong>
          <span>ou <button type="button" onClick={() => document.getElementById("xml-input")?.click()}>selecione os arquivos</button></span>
        </div>
      </div>
      <div className="upload-action">
        <label className={busy ? "primary-button disabled" : "primary-button"} htmlFor="xml-input">
          {busy ? <LoaderCircle className="spin" size={19} /> : <Upload size={19} />}
          <span>{busy ? "Analisando" : "Selecionar XMLs"}</span>
        </label>
        <input
          id="xml-input"
          type="file"
          accept=".xml,text/xml,application/xml"
          multiple
          disabled={busy}
          onChange={(event) => selectFiles(event.target.files)}
        />
        <small>Formatos aceitos: XML<br />Tamanho máximo: 10 MB por arquivo</small>
      </div>
    </section>
  );
}

