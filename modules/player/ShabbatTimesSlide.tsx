export function ShabbatTimesSlide({
  name,
  candles,
  havdalah,
  city,
}: {
  name: string;
  candles: string;
  havdalah?: string;
  city: string;
}) {
  return (
    <div className="shabbat-times">
      <p className="shabbat-kicker">זמני שבת</p>
      <strong>{name ? `פרשת ${name}` : "פרשת השבוע"}</strong>
      <div className="shabbat-cards">
        <article>
          <img src="/candles.gif" alt="" />
          <span>כניסת שבת</span>
          <b>{candles || "—"}</b>
        </article>
        <article>
          <img src="/torah.gif" alt="" />
          <span>יציאת שבת</span>
          <b>{havdalah || "—"}</b>
        </article>
      </div>
      {city ? <em>{city}</em> : null}
    </div>
  );
}
