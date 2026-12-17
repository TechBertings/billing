import React from "react";

const LOGO = `url(${process.env.PUBLIC_URL}/fortiserv_logo.png)`;

// ginagawang solid green ang hugis ng logo
const logoStyle = {
  WebkitMaskImage: LOGO,
  maskImage: LOGO,
  WebkitMaskSize: "contain",
  maskSize: "contain",
  WebkitMaskRepeat: "no-repeat",
  maskRepeat: "no-repeat",
};

// green glow sa mga sulok
const glowStyle = {
  background:
    "radial-gradient(circle at 100% 0%, rgba(34,197,94,0.12), transparent 45%), radial-gradient(circle at 0% 100%, rgba(34,197,94,0.12), transparent 45%)",
};

export default function LogoBackground() {
  return (
    <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden pointer-events-none print:hidden">
      <div className="absolute inset-0" style={glowStyle} />
      <div className="absolute flex flex-wrap content-start justify-center gap-20 -inset-1/4 -rotate-12 opacity-[0.07]">
        {Array.from({ length: 200 }, (_, i) => (
          <span key={i} className="w-12 h-12 bg-green-700" style={logoStyle} />
        ))}
      </div>
    </div>
  );
}