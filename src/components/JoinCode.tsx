import { useEffect, useState } from "react";
import QRCode from "qrcode";
export default function JoinCode({ url }: { url: string }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false;
    QRCode.toDataURL(url, {
      width: 280,
      margin: 4,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((value) => {
        if (!disposed) setImage(value);
      })
      .catch(() => {
        if (!disposed) setError("Could not generate QR code.");
      });
    return () => {
      disposed = true;
    };
  }, [url]);
  return (
    <div className="join-code">
      {image ? (
        <img src={image} width={280} height={280} alt="Scan to join Summa" />
      ) : (
        <p className="muted">{error || "Generating QR code…"}</p>
      )}
      <span className="muted">{new URL(url).host}</span>
    </div>
  );
}
