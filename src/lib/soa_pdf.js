import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

const randomOwnerPw = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");

// html: the full string from buildSOAEmailHTML
// password: what the client must type to open the file
export async function buildProtectedSOAPdf(html, password) {
  const host = document.createElement("div");
  host.className = "soa-pdf";
  host.style.cssText =
    "position:fixed;left:-10000px;top:0;width:780px;background:#fff;" +
    "font-family:Arial,Helvetica,sans-serif;font-size:9.5px;line-height:1.45;color:#222;";
  host.innerHTML = html
    .replace(/^[\s\S]*?<body[^>]*>/i, "")
    .replace(/<\/body>[\s\S]*$/i, "");

  // override ng app CSS at email-only styles habang nagre-render
  const style = document.createElement("style");
  style.textContent = `
    img { display: inline-block !important; }
       .soa-pdf img { max-width: none !important; }
    .soa-pdf img[height="16"] {
      height: 16px !important;
      width: auto !important;
      max-width: 60px !important;
    }
    .soa-pdf div { box-shadow: none !important; }
    .soa-pdf > div { margin: 0 auto !important; }
    .soa-pdf table { max-height: none !important; overflow: visible !important; }
  `;
  document.head.appendChild(style);
  document.body.appendChild(host);

  try {
    await Promise.all(
      Array.from(host.querySelectorAll("img"), (i) => i.decode().catch(() => {}))
    );

    // Watermark: palitan ang Gmail hack ng tunay na centered image
    const hack = host.querySelector('img[style*="opacity:0.08"]');
    if (hack) {
      const table = hack.closest("table");
      const src = hack.src;
      hack.closest("td").remove();

      const wrap = document.createElement("div");
      wrap.style.position = "relative";
      table.before(wrap);
      wrap.appendChild(table);

      const mark = new Image();
      mark.src = src;
      mark.style.cssText = "position:absolute;width:300px;opacity:0.08;";
      wrap.appendChild(mark);
      await mark.decode().catch(() => {});
      mark.style.left = `${(wrap.offsetWidth - mark.offsetWidth) / 2}px`;
      mark.style.top = `${(wrap.offsetHeight - mark.offsetHeight) / 2}px`;
    }

    const canvas = await html2canvas(host, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      windowWidth: 780,
    });

    const pdf = new jsPDF({
      unit: "pt",
      format: "a4",
      encryption: {
        userPassword: password,
        ownerPassword: randomOwnerPw(),
        userPermissions: ["print"],
      },
    });

    // Laging kasya sa isang A4 page
    const margin = 20;
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const ratio = Math.min(
      (pageW - margin * 2) / canvas.width,
      (pageH - margin * 2) / canvas.height
    );
    const w = canvas.width * ratio;
    const h = canvas.height * ratio;
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", (pageW - w) / 2, margin, w, h);

    return pdf.output("datauristring").split(",")[1];
  } finally {
    host.remove();
    style.remove();
  }
}