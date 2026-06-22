import { useState } from "react";
import { ConnectReportingChart } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";
import "./ReportingChart.css";

type ReportName = "net_volume" | "gross_volume";
type IntervalType = "" | "day" | "month" | "quarter" | "year";

function toDate(value: string): Date | undefined {
  return value ? new Date(value) : undefined;
}

function toInputValue(date: Date | undefined): string {
  if (!date) return "";
  return date.toISOString().slice(0, 10);
}

export default function ReportingChart() {
  const [reportName, setReportName] = useState<ReportName>("net_volume");
  const [intervalStart, setIntervalStart] = useState<Date | undefined>(undefined);
  const [intervalEnd, setIntervalEnd] = useState<Date | undefined>(undefined);
  const [intervalType, setIntervalType] = useState<IntervalType>("");

  return (
    <div className="rc-page">
      <div className="rc-config">
        <div className="rc-config-field">
          <label className="rc-label">Report</label>
          <div className="rc-report-toggle">
            {(["net_volume", "gross_volume"] as ReportName[]).map((r) => (
              <button
                key={r}
                type="button"
                className={`rc-report-btn${reportName === r ? " rc-report-btn--active" : ""}`}
                onClick={() => setReportName(r)}
              >
                {r === "net_volume" ? "Net volume" : "Gross volume"}
              </button>
            ))}
          </div>
        </div>

        <div className="rc-config-field">
          <label htmlFor="intervalStart" className="rc-label">Start date</label>
          <input
            id="intervalStart"
            type="date"
            className="rc-input"
            value={toInputValue(intervalStart)}
            max={toInputValue(intervalEnd)}
            onChange={(e) => setIntervalStart(toDate(e.target.value))}
          />
        </div>

        <div className="rc-config-field">
          <label htmlFor="intervalEnd" className="rc-label">End date</label>
          <input
            id="intervalEnd"
            type="date"
            className="rc-input"
            value={toInputValue(intervalEnd)}
            min={toInputValue(intervalStart)}
            onChange={(e) => setIntervalEnd(toDate(e.target.value))}
          />
        </div>

        <div className="rc-config-field">
          <label htmlFor="intervalType" className="rc-label">Granularity</label>
          <select
            id="intervalType"
            className="rc-select"
            value={intervalType}
            onChange={(e) => setIntervalType(e.target.value as IntervalType)}
          >
            <option value="">Auto</option>
            <option value="day">Day</option>
            <option value="month">Month</option>
            <option value="quarter">Quarter</option>
            <option value="year">Year</option>
          </select>
        </div>

        <button
          type="button"
          className="rc-reset-btn"
          onClick={() => {
            setIntervalStart(undefined);
            setIntervalEnd(undefined);
            setIntervalType("");
          }}
        >
          Reset dates
        </button>
      </div>

      <ConnectComponentWrapper>
        <ConnectReportingChart
          reportName={reportName}
          {...(intervalStart ? { intervalStart } : {})}
          {...(intervalEnd ? { intervalEnd } : {})}
          {...(intervalType ? { intervalType } : {})}
        />
      </ConnectComponentWrapper>
    </div>
  );
}
