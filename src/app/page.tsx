import { EvidenceHud, Redacted } from "@/components/Evidence";
import { CaseLinks, ProjectList, SkillList } from "@/components/Lists";
import ReportNote from "@/components/ReportNote";
import Shell from "@/components/Shell";
import World from "@/components/World";
import { contact, education, plain, profile, projects, skills, subjectProfile } from "@/content";

const worldContent = {
  caseNo: profile.caseNo,
  name: profile.displayName,
  role: profile.role,
  profile: subjectProfile,
  skills: skills.map(({ name, area, level }) => ({ name, area, level })),
  projects: projects.map(({ name, summary, stack, closed }) => ({ name, summary, stack, closed })),
  education,
  contact,
  prompt: `${profile.handle}@${profile.host}:~$`,
};

/**
 * Each exhibit is a tall stretch of page. The camera travels to the exhibit
 * while the section scrolls in and rests over it around the section's middle.
 * The caption sticks to the bottom of the screen meanwhile.
 */
function Exhibit({
  id,
  stage,
  exhibit,
  letter,
  title,
  hint,
  extra,
  children,
}: {
  id: string;
  stage: string;
  exhibit?: number;
  letter: string;
  title: string;
  hint?: string;
  extra?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="exhibit" id={id} data-stage={stage} data-station={stage} aria-labelledby={`h-${id}`}>
      {exhibit !== undefined && <span className="exhibit-marker" data-exhibit={exhibit} />}
      <div className="caption">
        <h2 id={`h-${id}`}>
          <span className="caption-letter">{letter}</span> {title}
        </h2>
        {hint && <p className="caption-hint">{hint}</p>}
        {extra}
      </div>
      {children}
    </section>
  );
}

export default function Home() {
  const name = profile.displayName.charAt(0) + profile.displayName.slice(1).toLowerCase();
  const links = [
    contact.email && { label: "email", href: `mailto:${contact.email}`, text: contact.email },
    contact.github && { label: "github", href: contact.github, text: contact.github.replace(/^https?:\/\//, "") },
    contact.linkedin && { label: "linkedin", href: contact.linkedin, text: contact.linkedin.replace(/^https?:\/\//, "") },
  ].filter(Boolean) as { label: string; href: string; text: string }[];

  return (
    <>
      <World content={worldContent} />
      <EvidenceHud photo={profile.photo} />

      <header className="hero" data-stage="hero" data-station="hero">
        <h1 className="sr-only">
          {name}, {profile.role}. Case file {profile.caseNo}.
        </h1>
        <div className="hero-top">
          <p>Case file {profile.caseNo}</p>
        </div>
        <div className="hero-bottom">
          <p className="lead">An unidentified subject has been flagged. Five exhibits are on file.</p>
          <p className="hint">Scroll to follow the string. Your cursor is the flashlight.</p>
        </div>
        <div className="hero-fallback" aria-hidden="true">
          <p>Case file {profile.caseNo}</p>
          <p className="hero-fallback-title">Unidentified</p>
        </div>
      </header>

      <main>
        <Exhibit id="exhibit-a" stage="profile" exhibit={0} letter="Exhibit A" title="Subject profile" hint="Move the magnifying glass over the blacked-out words.">
          <div className="fallback">
            <Redacted text={subjectProfile} />
          </div>
        </Exhibit>

        <Exhibit id="exhibit-b" stage="board" exhibit={1} letter="Exhibit B" title="Known skills" hint="Touch a card to see what it's tied to.">
          <div className="fallback">
            <SkillList skills={skills} />
          </div>
        </Exhibit>

        <Exhibit id="exhibit-c" stage="cases" exhibit={2} letter="Exhibit C" title="Case history" hint="Click a folder to open it." extra={<CaseLinks projects={projects} />}>
          <div className="fallback fallback-focusable">
            <ProjectList projects={projects} />
          </div>
        </Exhibit>

        <Exhibit id="exhibit-d" stage="idcard" exhibit={3} letter="Exhibit D" title="Identification">
          <dl className="fallback">
            <dt>Institution</dt>
            <dd>{education.school}</dd>
            <dt>Program</dt>
            <dd>{education.program}</dd>
            <dt>Standing</dt>
            <dd>{education.year}</dd>
          </dl>
        </Exhibit>

        {/* The finale is pinned: the camera holds still while the photo assembles over the scroll. */}
        <section className="finale" id="exhibit-e" aria-labelledby="h-exhibit-e">
          <div className="finale-track" id="finale-track">
            <span className="exhibit-marker exhibit-marker-late" data-exhibit={4} />
            <div className="finale-pin" data-stage="finale" data-station="finale" data-track="#finale-track">
              <div className="caption">
                <h2 id="h-exhibit-e">
                  <span className="caption-letter">Exhibit E</span> Identification complete
                </h2>
              </div>
            </div>
          </div>
          <div className="fallback">
            <p>
              Subject identified: {name}, {profile.role}. {education.school}, {education.year.toLowerCase()}.
            </p>
            <p>{plain(subjectProfile)}</p>
          </div>
        </section>

        <section className="exhibit exhibit-overview" data-station="overview" aria-label="Case overview">
          <div className="caption">
            <p className="caption-title">Every thread leads to one person.</p>
          </div>
        </section>

        <section className="exhibit exhibit-last" id="contact" data-stage="typewriter" data-station="typewriter" aria-labelledby="h-contact">
          <ReportNote>
            {/* the field report the typewriter just typed, laid on the desk */}
            <div className="note">
              <h2 id="h-contact" className="sr-only">
                Contact the subject
              </h2>
              <p className="report-head" aria-hidden="true">
                FIELD REPORT
              </p>
              <p className="report-meta" aria-hidden="true">
                RE: CASE {profile.caseNo}
                <br />
                TO: THE SUBJECT
              </p>
              <p className="report-line">Subject can be reached at:</p>
              <ul className="contact-links">
                {links.map((l) => (
                  <li key={l.label}>
                    <span>{l.label.toUpperCase()}</span> <a href={l.href}>{l.text}</a>
                  </li>
                ))}
              </ul>
              <p className="report-line">End of report.</p>
              <Shell />
              <p className="note-foot">Case {profile.caseNo} closed. Built with Next.js, Three.js and Lettra.</p>
            </div>
          </ReportNote>
        </section>
      </main>
    </>
  );
}
