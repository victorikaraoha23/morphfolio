export function PortfolioSocialImage() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px",
        background: "linear-gradient(135deg, #F7F6F2 0%, #F1EDE8 58%, #F7DDE9 100%)",
        color: "#161614",
        fontFamily: "Arial, sans-serif"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", width: 58, height: 58, borderRadius: 18, alignItems: "center", justifyContent: "center", background: "#DF1377", color: "#FFFFFF", fontSize: 25, fontWeight: 800 }}>VI</div>
        <div style={{ display: "flex", fontSize: 25, fontWeight: 700 }}>Victor Ikaraoha</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 1000 }}>
        <div style={{ display: "flex", color: "#C20E66", fontSize: 19, fontWeight: 800, letterSpacing: 4 }}>SOFTWARE DEVELOPER · INDEPENDENT PRODUCT BUILDER</div>
        <div style={{ display: "flex", fontSize: 82, lineHeight: 1.02, fontWeight: 800, letterSpacing: -5 }}>Building software with purpose.</div>
        <div style={{ display: "flex", color: "#5F5B57", fontSize: 27, lineHeight: 1.35 }}>Practical AI, automation, and thoughtful engineering.</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: "#5F5B57", fontSize: 19 }}>
        <div style={{ display: "flex" }}>MORPHFOLIO</div>
        <div style={{ display: "flex" }}>morphfolio.vercel.app</div>
      </div>
    </div>
  );
}
