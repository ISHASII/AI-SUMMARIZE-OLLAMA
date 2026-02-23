import express from "express";
import cors from "cors";
import axios from "axios";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const multer = require("multer");
const pdfParse = require("pdf-parse");
import mammoth from "mammoth";
console.log("pdfParse module:", pdfParse, "type", typeof pdfParse);

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

async function generateSummary(article) {
  const response = await axios.post("http://localhost:11434/api/generate", {
    model: "llama3",
    stream: false,
    prompt: `
Ringkas artikel berikut ke dalam Bahasa Indonesia.

ATURAN:
- Gunakan bahasa Indonesia yang jelas dan formal
- Ringkas menjadi 1–2 paragraf saja
- Fokus pada inti informasi
- Jangan menambahkan opini baru
- Jangan menerjemahkan ke bahasa lain

ARTIKEL:
${article}
      `,
  });

  return response.data.response.trim();
}

app.post("/summarize", async (req, res) => {
  try {
    console.log("Request masuk...");
    const { article } = req.body;

    if (!article) {
      return res.status(400).json({ error: "Artikel kosong" });
    }

    const summary = await generateSummary(article);

    console.log("Ringkasan:", summary);

    res.json({ summary });
  } catch (error) {
    console.error("ERROR SERVER:", error.message);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/summarize-file", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Tidak ada file yang diupload" });
    }

    const { originalname, mimetype, buffer } = req.file;
    let textContent = "";

    if (mimetype === "application/pdf" || originalname.endsWith(".pdf")) {
      const pdfInstance = new pdfParse.PDFParse({ data: buffer });
      const data = await pdfInstance.getText();
      textContent = data.text;
    } else if (
      mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      mimetype === "application/msword" ||
      originalname.match(/\.(docx?|doc)$/i)
    ) {
      const result = await mammoth.extractRawText({ buffer });
      textContent = result.value;
    } else {
      return res.status(400).json({ error: "Tipe file tidak didukung" });
    }

    if (!textContent || !textContent.trim()) {
      return res
        .status(400)
        .json({ error: "Gagal mengekstrak teks dari file tersebut" });
    }

    console.log(
      `Teks diekstrak dari ${originalname}, panjang ${
        textContent.length
      } karakter`,
    );

    const summary = await generateSummary(textContent);

    res.json({ summary });
  } catch (error) {
    console.error("ERROR SERVER (file)", error.message);
    res.status(500).json({ error: "Server error" });
  }
});

app.listen(5000, () =>
  console.log("🚀 Server running on http://localhost:5000"),
);
