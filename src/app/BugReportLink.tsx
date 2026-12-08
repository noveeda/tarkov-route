export function BugReportLink() {
  return (
    <a
      className="bug-report-link"
      href="https://github.com/noveeda/tarkov-route/issues/new?template=bug-report.yml"
      target="_blank"
      rel="noreferrer"
    >
      버그 제보 <span aria-hidden="true">↗</span>
    </a>
  );
}
