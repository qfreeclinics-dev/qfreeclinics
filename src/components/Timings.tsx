/** A doctor's weekly timings (the text made by formatHours) as rows: the days on the left, each session in its own box. */
export default function Timings({ text }: { text: string }) {
  return (
    <div className="timings">
      {text.split("; ").map((group) => {
        const at = group.search(/\d/); // the days end where the first time starts
        return (
          <div key={group}>
            <b>{group.slice(0, at).trim()}</b>
            <p>{group.slice(at).split(", ").map((x) => <span key={x}>{x.replace("–", " – ")}</span>)}</p>
          </div>
        );
      })}
    </div>
  );
}
