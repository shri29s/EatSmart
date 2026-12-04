const DOWNLOAD_URL =
  "https://github.com/shri29s/EatSmart/releases/latest/download/eatsmart.apk";

document.querySelectorAll("[data-download-link]").forEach((link) => {
  link.href = DOWNLOAD_URL;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
});

document.querySelectorAll(".screenshot-img").forEach((img) => {
  if (img.complete && img.naturalWidth > 0) {
    img.parentElement?.classList.add("has-image");
  }
});

const yearEl = document.getElementById("year");
if (yearEl) {
  yearEl.textContent = String(new Date().getFullYear());
}
