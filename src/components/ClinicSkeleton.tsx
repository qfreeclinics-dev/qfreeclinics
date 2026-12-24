/** Placeholder in the shape of the clinic page: hero, phone boxes, three steps and doctor cards. */
export default function ClinicSkeleton() {
  return (
    <div className="cps" role="status" aria-busy="true" aria-label="Loading">
      <div className="cp-hero">
        <span className="cps-logo" />
        <span className="cps-line title" />
        <span className="cps-line" />
        <div className="cp-actions"><span className="cps-btn wide" /><span className="cps-btn" /></div>
      </div>
      <div className="phones">{[0, 1].map((i) => <span key={i} className="skelbox cps-phone" />)}</div>
      <div className="cp-steps">{[0, 1, 2].map((i) => <span key={i} className="skelbox cps-step" />)}</div>
      <div className="card">
        {[0, 1].map((i) => (
          <div key={i} className="cps-doc">
            <span className="skelbox cps-avatar" />
            <span className="skelcol"><span className="skelbox" /><span className="skelbox short" /></span>
          </div>
        ))}
      </div>
    </div>
  );
}
