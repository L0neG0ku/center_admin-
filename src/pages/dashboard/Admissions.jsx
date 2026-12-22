import { useMemo, useState } from "react";
import {
  Btn,
  Fact,
  PageHead,
  Panel,
  Search,
  StatCard,
  Tabs,
  Tag,
  Who,
} from "../../components/dash/ui.jsx";
import DataTable from "../../components/dash/DataTable.jsx";
import { Modal } from "../../components/dash/Overlay.jsx";
import { useToast } from "../../components/dash/Toast.jsx";
import * as api from "../../api/endpoints.js";
import { useAction, useResource } from "../../api/useResource.js";

/**
 * Families who have asked for a place.
 *
 * This page used to say admissions were not built, and it was right: the API
 * had children and guardian invites — enrolment — and nothing before it. A
 * parent who tapped Enroll in the Kribble app filled in a form that was then
 * thrown away, and was told it had been submitted.
 *
 * The pipeline exists now, and this is where it arrives. Two things are worth
 * knowing before reading the code.
 *
 * **Accepting is not a reply.** It creates the child, enrols them in the room
 * chosen in the dialog and sends the guardian invite to the number the parent
 * applied with — the same path as adding a family in person. The roster,
 * consent, chat and invoices all hang off that, which is why the dialog
 * insists on a classroom and a fee plan rather than guessing at either.
 *
 * **Declining is written to a parent, not to a file.** The reason is required
 * and they read it in the app. "No" on its own is the worst answer a
 * marketplace can give: it leaves a family unable to tell whether to ask
 * again next term or to look elsewhere.
 */

const STATUS_TONE = {
  SUBMITTED: "amber",
  ACCEPTED: "green",
  DECLINED: "grey",
  WITHDRAWN: "grey",
};

const STATUS_LABEL = {
  SUBMITTED: "Waiting on you",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn by parent",
};

const PROGRAMME_LABEL = {
  DAYCARE: "Day care",
  PRESCHOOL: "Pre-school",
};

const RELATION_LABEL = {
  MOTHER: "Mother",
  FATHER: "Father",
  GUARDIAN: "Guardian",
};

const GENDER_LABEL = { MALE: "Boy", FEMALE: "Girl", OTHER: "Other" };

/** The centre's day, not the browser's — a centre in Gurugram reading this
 *  from a laptop set to UTC must still see the date the parent chose. */
function when(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  });
}

/** "2 yr 5 mo", so nobody has to do the arithmetic to spot a wrong year. */
function age(dateOfBirth) {
  if (!dateOfBirth) return "";
  const born = new Date(dateOfBirth);
  const now = new Date();
  let months = (now.getFullYear() - born.getFullYear()) * 12;
  months += now.getMonth() - born.getMonth();
  if (now.getDate() < born.getDate()) months -= 1;
  if (months < 0) return "";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return `${rest} mo`;
  if (rest === 0) return `${years} yr`;
  return `${years} yr ${rest} mo`;
}

/** Days since it landed — how long this family has been waiting on us. */
function waitingDays(submittedAt) {
  if (!submittedAt) return 0;
  const ms = Date.now() - new Date(submittedAt).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
}

const PREWRAP = { whiteSpace: "pre-wrap" };

export default function Admissions() {
  const toast = useToast();
  const [tab, setTab] = useState("SUBMITTED");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null);
  const [accepting, setAccepting] = useState(null);
  const [declining, setDeclining] = useState(null);

  const listCall = useResource(
    (signal) => api.listApplications({ per_page: 100 }, { signal }),
    []
  );
  const roomsCall = useResource((signal) => api.listClassrooms({ signal }), []);

  const applications = useMemo(() => listCall.data || [], [listCall.data]);
  const rooms = useMemo(() => roomsCall.data || [], [roomsCall.data]);

  const waiting = useMemo(
    () => applications.filter((a) => a.status === "SUBMITTED"),
    [applications]
  );

  /* The number that should make somebody uncomfortable: the longest any
     family has been left without an answer. */
  const longestWait = useMemo(
    () =>
      waiting.reduce(
        (worst, a) => Math.max(worst, waitingDays(a.submitted_at)),
        0
      ),
    [waiting]
  );

  const accepted = useMemo(
    () => applications.filter((a) => a.status === "ACCEPTED").length,
    [applications]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return applications
      .filter((a) => (tab === "ALL" ? true : a.status === tab))
      .filter((a) => {
        if (!needle) return true;
        return (
          (a.child_name || "").toLowerCase().includes(needle) ||
          (a.parent_name || "").toLowerCase().includes(needle) ||
          (a.contact_phone || "").toLowerCase().includes(needle) ||
          (a.public_id || "").toLowerCase().includes(needle)
        );
      });
  }, [applications, tab, query]);

  const columns = [
    {
      key: "child",
      header: "Child",
      render: (row) => (
        <Who
          name={row.child_name || "—"}
          sub={[age(row.child_date_of_birth), PROGRAMME_LABEL[row.programme]]
            .filter(Boolean)
            .join(" · ")}
          icon="baby"
        />
      ),
    },
    {
      key: "parent",
      header: "Parent",
      render: (row) => (
        <div>
          <div>{row.parent_name || "—"}</div>
          <small className="muted">{row.contact_phone || "—"}</small>
        </div>
      ),
    },
    {
      key: "allergies",
      header: "Allergies",
      render: (row) =>
        row.allergies ? (
          <Tag tone="red">{row.allergies}</Tag>
        ) : (
          <span className="muted">None declared</span>
        ),
    },
    {
      key: "submitted",
      header: "Applied",
      render: (row) => {
        const days = waitingDays(row.submitted_at);
        if (row.status !== "SUBMITTED") return when(row.submitted_at);
        return (
          <div>
            <div>{when(row.submitted_at)}</div>
            <small className={days >= 3 ? "dfield__error" : "muted"}>
              {days === 0
                ? "today"
                : `waiting ${days} day${days === 1 ? "" : "s"}`}
            </small>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <Tag tone={STATUS_TONE[row.status] || "grey"} dot>
          {STATUS_LABEL[row.status] || row.status}
        </Tag>
      ),
    },
  ];

  return (
    <>
      <PageHead
        title="Admissions"
        sub="Families who have asked for a place through the Kribble app."
      >
        <Search
          value={query}
          onChange={setQuery}
          placeholder="Child, parent, phone or APP-id..."
        />
      </PageHead>

      <div className="stats">
        <StatCard
          icon="userPlus"
          tone="amber"
          label="Waiting on you"
          value={listCall.loading ? "—" : waiting.length}
        />
        <StatCard
          icon="clock"
          tone={longestWait >= 3 ? "red" : "brand"}
          label="Longest wait"
          value={longestWait === 0 ? "—" : `${longestWait}d`}
        />
        <StatCard
          icon="checkCircle"
          tone="green"
          label="Accepted"
          value={listCall.loading ? "—" : accepted}
        />
      </div>

      <Panel
        title="Applications"
        sub="Oldest first — the family waiting longest is at the top."
        tools={
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "SUBMITTED", label: "Waiting", count: waiting.length },
              { id: "ACCEPTED", label: "Accepted" },
              { id: "DECLINED", label: "Declined" },
              { id: "ALL", label: "All" },
            ]}
          />
        }
        flush
      >
        {listCall.error ? (
          <div className="empty">
            <strong>Could not load applications.</strong>
            <p>{listCall.error.message || "Please try again."}</p>
            <Btn variant="ghost" onClick={listCall.reload}>
              Try again
            </Btn>
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(row) => row.public_id}
            onRowClick={(row) => setOpen(row)}
            empty={{
              title: tab === "SUBMITTED" ? "Nothing waiting" : "Nothing here yet",
              body:
                tab === "SUBMITTED"
                  ? "When a parent applies through the app, they appear here."
                  : "Try another tab, or clear the search.",
            }}
          />
        )}
      </Panel>

      {open ? (
        <ApplicationDetail
          application={open}
          onClose={() => setOpen(null)}
          onAccept={() => {
            setAccepting(open);
            setOpen(null);
          }}
          onDecline={() => {
            setDeclining(open);
            setOpen(null);
          }}
        />
      ) : null}

      {accepting ? (
        <AcceptDialog
          application={accepting}
          rooms={rooms}
          onClose={() => setAccepting(null)}
          onDone={(result) => {
            const child = accepting.child_name;
            setAccepting(null);
            listCall.reload();
            toast(`${child} is enrolled — invitation sent to ${result.invite_sent_to}`);
          }}
        />
      ) : null}

      {declining ? (
        <DeclineDialog
          application={declining}
          onClose={() => setDeclining(null)}
          onDone={() => {
            setDeclining(null);
            listCall.reload();
            toast("The parent has been told, with your reason");
          }}
        />
      ) : null}
    </>
  );
}

/* ---------------------------------------------------------------- detail */

function ApplicationDetail({ application, onClose, onAccept, onDecline }) {
  const open = application.status === "SUBMITTED";

  return (
    <Modal
      title={application.child_name || "Application"}
      sub={`${PROGRAMME_LABEL[application.programme] || ""} · ${application.public_id}`}
      onClose={onClose}
      size="lg"
      footer={
        open ? (
          <>
            <Btn variant="ghost" onClick={onDecline}>
              Decline
            </Btn>
            <Btn onClick={onAccept}>Offer a place</Btn>
          </>
        ) : (
          <Btn variant="ghost" onClick={onClose}>
            Close
          </Btn>
        )
      }
    >
      {/* Allergies first and alone. It is the one line on this page that
          somebody has to read, so it does not share a row with anything. */}
      {application.allergies ? (
        <section className="dsec">
          <h3>Allergies</h3>
          <p>
            <Tag tone="red">{application.allergies}</Tag>
          </p>
        </section>
      ) : null}

      <section className="dsec">
        <h3>The child</h3>
        <div className="dgrid">
          <Fact label="Name" value={application.child_name} />
          <Fact
            label="Date of birth"
            value={[
              when(application.child_date_of_birth),
              age(application.child_date_of_birth)
                ? `(${age(application.child_date_of_birth)})`
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          />
          <Fact
            label="Gender"
            value={
              GENDER_LABEL[application.child_gender] || application.child_gender
            }
          />
          <Fact
            label="Would like to start"
            value={when(application.preferred_start_date)}
          />
        </div>
      </section>

      <section className="dsec">
        <h3>Who applied</h3>
        <div className="dgrid">
          <Fact label="Name" value={application.parent_name} />
          <Fact
            label="Relation to child"
            value={
              RELATION_LABEL[application.guardian_relation] ||
              application.guardian_relation
            }
          />
          <Fact label="Phone" value={application.contact_phone} />
          <Fact label="Applied on" value={when(application.submitted_at)} />
        </div>
      </section>

      {application.medical_notes ? (
        <section className="dsec">
          <h3>Health and routine</h3>
          <p style={PREWRAP}>{application.medical_notes}</p>
        </section>
      ) : null}

      {application.note ? (
        <section className="dsec">
          <h3>From the parent</h3>
          <p style={PREWRAP}>{application.note}</p>
        </section>
      ) : null}

      {application.decline_reason ? (
        <section className="dsec">
          <h3>Reason given to the parent</h3>
          <p style={PREWRAP}>{application.decline_reason}</p>
        </section>
      ) : null}

      {application.child_public_id ? (
        <section className="dsec">
          <h3>Enrolled</h3>
          <p className="muted">
            This family is on your roster as {application.child_public_id}.
          </p>
        </section>
      ) : null}
    </Modal>
  );
}

/* ---------------------------------------------------------------- accept */

function AcceptDialog({ application, rooms, onClose, onDone }) {
  const activeRooms = useMemo(
    () => rooms.filter((room) => room.is_active !== false),
    [rooms]
  );

  const [classroomId, setClassroomId] = useState(activeRooms[0]?.id || "");
  const [feePlan, setFeePlan] = useState("");
  const [localError, setLocalError] = useState("");

  const accept = useAction((payload) =>
    api.acceptApplication(application.public_id, payload)
  );

  async function submit() {
    if (!classroomId) return setLocalError("Choose a classroom.");
    if (!feePlan.trim()) return setLocalError("Enter a fee plan.");
    setLocalError("");
    try {
      onDone(
        await accept.run({
          classroom_id: classroomId,
          fee_plan: feePlan.trim(),
        })
      );
    } catch {
      // Held by the hook and shown below.
    }
  }

  return (
    <Modal
      title={`Offer a place to ${application.child_name}`}
      sub="This enrols the child and texts the parent an invitation."
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose} disabled={accept.busy}>
            Cancel
          </Btn>
          <Btn onClick={submit} disabled={accept.busy}>
            {accept.busy ? "Enrolling..." : "Offer the place"}
          </Btn>
        </>
      }
    >
      <p className="muted">
        {application.child_name} joins your roster, and an invitation goes to{" "}
        {application.contact_phone}. The parent accepts it in the Kribble app
        to see their child&apos;s day.
      </p>

      <label className="dfield">
        <span>Classroom</span>
        <select
          value={classroomId}
          onChange={(event) => setClassroomId(event.target.value)}
        >
          <option value="">Choose a room</option>
          {activeRooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </select>
        {activeRooms.length === 0 ? (
          <small className="dfield__error">
            Add a classroom first — a child is enrolled into one.
          </small>
        ) : null}
      </label>

      <label className="dfield">
        <span>Fee plan</span>
        <input
          value={feePlan}
          onChange={(event) => setFeePlan(event.target.value)}
          placeholder="e.g. Full-day monthly"
        />
        <small className="muted">
          The label that appears on this family&apos;s enrolment.
        </small>
      </label>

      {localError ? <p className="dfield__error">{localError}</p> : null}
      {accept.error ? (
        <p className="dfield__error">
          {accept.error.message || "That did not go through."}
        </p>
      ) : null}
    </Modal>
  );
}

/* --------------------------------------------------------------- decline */

function DeclineDialog({ application, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState("");
  const decline = useAction((text) =>
    api.declineApplication(application.public_id, text)
  );

  async function submit() {
    if (reason.trim().length < 3) {
      return setLocalError("Give the parent a reason — they will read it.");
    }
    setLocalError("");
    try {
      await decline.run(reason.trim());
      onDone();
    } catch {
      // Held by the hook and shown below.
    }
  }

  return (
    <Modal
      title={`Decline ${application.child_name}`}
      sub="The parent sees what you write here."
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose} disabled={decline.busy}>
            Cancel
          </Btn>
          <Btn onClick={submit} disabled={decline.busy}>
            {decline.busy ? "Sending..." : "Send the decline"}
          </Btn>
        </>
      }
    >
      <label className="dfield">
        <span>Reason</span>
        <textarea
          rows={4}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="e.g. We have no infant places until April, but we would be glad to hear from you then."
          maxLength={500}
        />
        <small className="muted">
          A family who knows why can decide whether to ask again. One told only
          &quot;no&quot; simply goes elsewhere.
        </small>
      </label>

      {localError ? <p className="dfield__error">{localError}</p> : null}
      {decline.error ? (
        <p className="dfield__error">
          {decline.error.message || "That did not go through."}
        </p>
      ) : null}
    </Modal>
  );
}
