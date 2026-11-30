// /selfcheck (task P2-D2): runs the generator's known-answer table and every golden replay
// fixture in this browser, lists each with pass or fail and its hashes, and sets
// `window.__selfcheck` to the report for the cross-browser test (task P2-D3). Not in the
// navigation (Docs/screens.md).
import { useEffect, useState } from 'react';
import { runSelfCheck } from '../game/selfcheck.ts';
import type { SelfCheckReport } from '../game/selfcheck.ts';
import './Tables.css';

declare global {
  interface Window {
    __selfcheck?: SelfCheckReport;
  }
}

export interface SelfCheckScreenProps {
  /** Runs the checks. The real ones unless a test passes another. */
  run?: () => SelfCheckReport;
}

export function SelfCheckScreen({ run = runSelfCheck }: SelfCheckScreenProps) {
  const [report] = useState(run);

  useEffect(() => {
    window.__selfcheck = report;
  }, [report]);

  return (
    <section className="table-screen selfcheck">
      <h1 className="table-screen__title">Self-check</h1>
      <p role="status" data-pass={report.pass}>
        {report.pass ? 'All checks pass' : 'Some checks fail'}: {report.passed} of {report.total},
        engine {report.engineVersion}.
      </p>
      <div className="table__scroll">
        <table className="table" aria-label="Checks">
          <thead>
            <tr>
              <th scope="col">Check</th>
              <th scope="col">Result</th>
              <th scope="col">Expected</th>
              <th scope="col">This browser</th>
            </tr>
          </thead>
          <tbody>
            {report.results.map((result) => (
              <tr key={result.name} className="table__row" data-pass={result.pass}>
                <td>{result.name}</td>
                <td>{result.pass ? 'Pass' : 'FAIL'}</td>
                <td>
                  <code>{result.expected}</code>
                </td>
                <td>
                  <code>{result.actual}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
