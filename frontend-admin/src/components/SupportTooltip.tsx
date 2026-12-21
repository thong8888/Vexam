/*
From Uiverse.io by Zain-Muhammad - https://uiverse.io/Zain-Muhammad/proud-ladybug-47
MIT License, Copyright (c) Zain-Muhammad (Zain Muhammad)
*/
import './SupportTooltip.css'

interface SupportTooltipProps {
  compact?: boolean
}

export default function SupportTooltip({ compact = false }: SupportTooltipProps) {
  return (
    <div className="vexam-support-wrapper">
      <ul className="vexam-support-container">
        <li className={`vexam-support-nav-link ${compact ? 'is-compact' : ''}`}>
          <div className="vexam-support-tab" title={compact ? 'Hỗ trợ kỹ thuật' : undefined}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              style={{ fill: 'none' }}
              fill="none"
              viewBox="0 0 16 16"
              height="16"
              width="16"
            >
              <path
                strokeLinejoin="round"
                strokeLinecap="round"
                stroke="currentColor"
                d="M1 10V8C1 2.5 6 1 8 1C10 1 15 2.5 15 8V10M1 10C1 10.5552 1 11.1543 1.0984 11.6204C1.24447 12.3122 2 13 3 13C4 13 4.75553 12.3122 4.9016 11.6204C5 11.1543 5 10.5552 5 10C5 9.44485 5 8.84565 4.9016 8.37961C4.75553 7.68776 4 7 3 7C2 7 1.24447 7.68776 1.0984 8.37961C1 8.84565 1 9.44485 1 10ZM15 10C15 10.5552 15 11.1543 14.9016 11.6204C14.7555 12.3122 14 13 13 13C12 13 11.2445 12.3122 11.0984 11.6204C11 11.1543 11 10.5552 11 10C11 9.44485 11 8.84565 11.0984 8.37961C11.2445 7.68776 12 7 13 7C14 7 14.7555 7.68776 14.9016 8.37961C15 8.84565 15 9.44485 15 10ZM15 10C15 15.5 12.5 15 8 15"
              />
            </svg>
            {!compact && <span>Hỗ trợ</span>}
          </div>

          <div className="vexam-support-tooltip">
            <ul className="vexam-support-menu">
              <li className="vexam-support-link">
                <a className="vexam-support-links" href="#support-hours" onClick={(e) => e.preventDefault()}>
                  <svg aria-hidden="true" role="img" viewBox="0 0 13.971 13.971" height="16" width="16" xmlns="http://www.w3.org/2000/svg">
                    <g>
                      <path d="M6.985 13.97a6.985 6.985 0 1 1 6.986-6.985 6.993 6.993 0 0 1-6.986 6.986zm0-13.47a6.485 6.485 0 1 0 6.486 6.485A6.493 6.493 0 0 0 6.985.5" />
                      <path d="M11.1 7.235H6.986a.25.25 0 0 1-.25-.25V1.972a.25.25 0 1 1 .5 0v4.763h3.866a.25.25 0 0 1 0 .5z" />
                    </g>
                  </svg>
                  <span>08:00 - 17:30</span>
                </a>
              </li>
              <li className="vexam-support-link">
                <a className="vexam-support-links" href="mailto:huythong8888@gmail.com">
                  <svg aria-hidden="true" role="img" viewBox="0 0 18.2 13.342" height="16" width="16" xmlns="http://www.w3.org/2000/svg">
                    <path
                      style={{ fill: 'currentColor' }}
                      d="M17.9 0H.3a.3.3 0 0 0-.3.3v12.742a.3.3 0 0 0 .3.3h17.6a.3.3 0 0 0 .3-.3V.3a.3.3 0 0 0-.3-.3M.85.5h16.554L9.101 6.364Zm6.983 5.576 1.124.799a.25.25 0 0 0 .29 0l1.527-1.08-.133.13 6.719 6.917H.956ZM.5 12.59V.867l6.918 4.915Zm10.533-6.978L17.7.902v11.574ZM.539.5.5.554V.5Z"
                    />
                  </svg>
                  <span>huythong8888@gmail.com</span>
                </a>
              </li>
            </ul>
          </div>
        </li>
      </ul>
    </div>
  )
}
