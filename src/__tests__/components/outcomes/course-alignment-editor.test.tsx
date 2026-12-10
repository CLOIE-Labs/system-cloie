import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: vi.fn() }),
}));

import { CourseAlignmentEditor } from "@/features/outcomes/components/course-alignment-editor";
import type {
  CourseAlignmentReview,
  CourseAlignment,
} from "@/features/outcomes/services/manage-course-alignment";

const COURSE_ID = "11111111-1111-4111-8111-111111111111";
const CILO_ID = "22222222-2222-4222-8222-222222222222";
const CILO_2_ID = "33333333-3333-4333-8333-333333333333";
const ILO_ID = "66666666-6666-4666-8666-666666666666";
const GO_ID = "44444444-4444-4444-8444-444444444444";
const GO_2_ID = "55555555-5555-4555-8555-555555555555";

const alignment: CourseAlignment = {
  course: {
    id: COURSE_ID,
    code: "GESTECH",
    title: "Science, Technology and Society",
    scope: "GENERAL_EDUCATION",
    geAlignmentMode: "ILO",
    program: null,
  },
  cilos: [{ id: CILO_ID, description: "Apply core concepts", mappings: [] }],
  targets: [{ id: ILO_ID, code: "ILO-1", description: "Think critically" }],
  unavailableTargets: [],
  readiness: "incomplete-mapping",
  freshnessToken: "freshness",
};

const commonAlignment: CourseAlignment = {
  ...alignment,
  course: { ...alignment.course, geAlignmentMode: "COMMON_PO" },
  targets: [{ id: ILO_ID, code: "COMMON-1", description: "Think critically" }],
};

const pspAlignment: CourseAlignment = {
  course: {
    id: COURSE_ID,
    code: "CS-101",
    title: "Computing",
    scope: "PROFESSIONAL",
    geAlignmentMode: "ILO",
    program: { id: "program-1", code: "BSCS", name: "Computer Science" },
  },
  cilos: [
    {
      id: CILO_ID,
      description: "Apply core concepts",
      mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }],
    },
  ],
  targets: [{ id: GO_ID, code: "PO-1", description: "Think critically" }],
  unavailableTargets: [],
  readiness: "ready",
  freshnessToken: "freshness",
};

const review: CourseAlignmentReview = {
  scope: "GENERAL_EDUCATION",
  geAlignmentMode: "ILO",
  courseId: COURSE_ID,
  before: [{ ciloId: CILO_ID, mappings: [] }],
  after: [{ ciloId: CILO_ID, mappings: [{ targetId: ILO_ID, manifestation: "LEARNING" }] }],
  additions: [{ ciloId: CILO_ID, targetId: ILO_ID, manifestation: "LEARNING" }],
  updates: [],
  removals: [],
  freshnessToken: "fresh",
  signature: "a".repeat(64),
};

const pspReview: CourseAlignmentReview = {
  scope: "PROFESSIONAL",
  geAlignmentMode: "ILO",
  courseId: COURSE_ID,
  before: [{ ciloId: CILO_ID, mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }] }],
  after: [{ ciloId: CILO_ID, mappings: [{ targetId: GO_ID, manifestation: "PRACTICE" }] }],
  additions: [],
  updates: [{ ciloId: CILO_ID, targetId: GO_ID, from: "LEARNING", to: "PRACTICE" }],
  removals: [],
  freshnessToken: "fresh",
  signature: "a".repeat(64),
};

type EditorActions = Pick<
  Parameters<typeof CourseAlignmentEditor>[0],
  "prepareAction" | "commitAction"
>;

function renderEditor({ prepareAction, commitAction }: EditorActions) {
  render(
    <CourseAlignmentEditor
      alignment={alignment}
      prepareAction={prepareAction}
      commitAction={commitAction}
    />
  );
}

function stageTarget() {
  const matrix = screen.getByTestId("manifestation-matrix");
  fireEvent.click(
    within(matrix).getByRole("button", { name: "CILO 1, ILO 1, manifestation: Learning" })
  );
}

describe("CourseAlignmentEditor", () => {
  let toastMessages: Array<{ kind: string; message: string }> = [];
  const toastListener = ((event: Event) => {
    const detail = (event as CustomEvent).detail;
    toastMessages.push({ kind: detail.kind, message: detail.message });
  }) as EventListener;

  beforeEach(() => {
    pushMock.mockClear();
    toastMessages = [];
    window.addEventListener("cloie-toast", toastListener);
  });

  afterEach(() => {
    window.removeEventListener("cloie-toast", toastListener);
  });

  it("stages an ILO manifestation, reviews the exact diff, and commits", async () => {
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review });
    const commitAction = vi
      .fn()
      .mockResolvedValue({ success: true, changed: 1, freshnessToken: "fresh" });
    renderEditor({ prepareAction, commitAction });

    expect(screen.getByTestId("manifestation-matrix")).toBeInTheDocument();
    expect(screen.getAllByText("ILO-1").length).toBeGreaterThan(0);
    stageTarget();
    expect(screen.getByText("1 of 1 CILOs covered")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Review 1 change/i }));
    await waitFor(() =>
      expect(prepareAction).toHaveBeenCalledWith({
        courseId: COURSE_ID,
        desired: [
          {
            ciloId: CILO_ID,
            mappings: [{ targetId: ILO_ID, manifestation: "LEARNING" }],
          },
        ],
        freshnessToken: "freshness",
      })
    );
    expect(
      await screen.findByRole("heading", { name: "Review Course alignment changes" })
    ).toBeInTheDocument();
    expect(screen.getByText(/ILO-1: Set to Learning \(L\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    await waitFor(() => expect(commitAction).toHaveBeenCalledWith(review, true));
    await waitFor(() => {
      expect(toastMessages).toContainEqual({
        kind: "success",
        message: "1 mapping change saved.",
      });
    });
    expect(pushMock).toHaveBeenCalledWith("/faculty/cilos");
    expect(screen.queryByText("1 mapping change saved.")).not.toBeInTheDocument();
  });

  it("reviews and commits a manifestation change from the desktop matrix", async () => {
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review: pspReview });
    const commitAction = vi
      .fn()
      .mockResolvedValue({ success: true, changed: 1, freshnessToken: "fresh" });
    render(
      <CourseAlignmentEditor
        alignment={pspAlignment}
        prepareAction={prepareAction}
        commitAction={commitAction}
      />
    );

    const matrix = screen.getByTestId("manifestation-matrix");
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 1, PO 1, manifestation: Practice" })
    );
    fireEvent.click(screen.getByRole("button", { name: /Review 1 change/i }));
    expect(
      await screen.findByRole("heading", { name: "Review Course alignment changes" })
    ).toBeInTheDocument();
    expect(screen.getByText(/PO-1: Learning \(L\) \u2192 Practice \(P\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    await waitFor(() => expect(commitAction).toHaveBeenCalledWith(pspReview, true));
    await waitFor(() => {
      expect(toastMessages).toContainEqual({
        kind: "success",
        message: "1 mapping change saved.",
      });
    });
    expect(pushMock).toHaveBeenCalledWith("/faculty/cilos");
  });

  it("shows archived PO manifestations read-only and keeps them out of draft saves", async () => {
    const ARCHIVED_GO_ID = "77777777-7777-4777-8777-777777777777";
    const archivedAlignment: CourseAlignment = {
      ...pspAlignment,
      cilos: [
        {
          id: CILO_ID,
          description: "Apply core concepts",
          mappings: [
            { targetId: GO_ID, manifestation: "LEARNING" },
            { targetId: ARCHIVED_GO_ID, manifestation: "PRACTICE" },
          ],
        },
      ],
      unavailableTargets: [{ id: ARCHIVED_GO_ID, code: "PO-9", description: "Retired outcome" }],
    };
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review: pspReview });
    render(
      <CourseAlignmentEditor
        alignment={archivedAlignment}
        prepareAction={prepareAction}
        commitAction={vi.fn()}
      />
    );

    // Historical manifestation renders read-only at both viewports; no picker exists for it.
    const archivedBlock = screen.getByTestId("archived-manifestation-rows");
    expect(within(archivedBlock).getByText("PO-9")).toBeInTheDocument();
    expect(within(archivedBlock).getByText("Archived")).toBeInTheDocument();
    expect(within(archivedBlock).getByText("Practice (P)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /PO-9/i })).toBeNull();

    // Review submits only the active-pair state; the archived pair is never written.
    const matrix = screen.getByTestId("manifestation-matrix");
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 1, PO 1, manifestation: Practice" })
    );
    fireEvent.click(screen.getByRole("button", { name: /Review 1 change/i }));
    await waitFor(() =>
      expect(prepareAction).toHaveBeenCalledWith({
        courseId: COURSE_ID,
        desired: [{ ciloId: CILO_ID, mappings: [{ targetId: GO_ID, manifestation: "PRACTICE" }] }],
        freshnessToken: "freshness",
      })
    );
  });

  it("keeps archived PO manifestations visible when no active POs exist", () => {
    const ARCHIVED_GO_ID = "77777777-7777-4777-8777-777777777777";
    render(
      <CourseAlignmentEditor
        alignment={{
          ...pspAlignment,
          targets: [],
          cilos: [
            {
              id: CILO_ID,
              description: "Apply core concepts",
              mappings: [{ targetId: ARCHIVED_GO_ID, manifestation: "OPPORTUNITY" }],
            },
          ],
          unavailableTargets: [
            { id: ARCHIVED_GO_ID, code: "PO-9", description: "Retired outcome" },
          ],
        }}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );

    expect(
      screen.getByText("No Program Outcomes have been defined for this program.")
    ).toBeInTheDocument();
    // The historical read-only manifestation stays visible even though the active
    // PO catalog is empty.
    const archivedBlock = screen.getByTestId("archived-manifestation-rows");
    expect(within(archivedBlock).getByText("PO-9")).toBeInTheDocument();
    expect(within(archivedBlock).getByText("Opportunity (O)")).toBeInTheDocument();
  });

  it("reports archived PO manifestations read-only in the review dialog", async () => {
    const ARCHIVED_GO_ID = "77777777-7777-4777-8777-777777777777";
    const ARCHIVED_GO_2_ID = "88888888-8888-4888-8888-888888888888";
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review: pspReview });
    render(
      <CourseAlignmentEditor
        alignment={{
          ...pspAlignment,
          cilos: [
            {
              id: CILO_ID,
              description: "Apply core concepts",
              mappings: [
                { targetId: GO_ID, manifestation: "LEARNING" },
                { targetId: ARCHIVED_GO_ID, manifestation: "PRACTICE" },
              ],
            },
            {
              id: CILO_2_ID,
              description: "Evaluate outcomes",
              mappings: [{ targetId: ARCHIVED_GO_2_ID, manifestation: "OPPORTUNITY" }],
            },
          ],
          unavailableTargets: [
            { id: ARCHIVED_GO_ID, code: "PO-9", description: "Retired outcome" },
            { id: ARCHIVED_GO_2_ID, code: "PO-8", description: "Retired outcome 2" },
          ],
        }}
        prepareAction={prepareAction}
        commitAction={vi.fn()}
      />
    );

    const matrix = screen.getByTestId("manifestation-matrix");
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 1, PO 1, manifestation: Practice" })
    );
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 2, PO 1, manifestation: Learning" })
    );
    fireEvent.click(screen.getByRole("button", { name: /Review 2 changes/i }));
    expect(
      await screen.findByRole("heading", { name: "Review Course alignment changes" })
    ).toBeInTheDocument();
    expect(screen.getByText("PO-9 (archived): Practice (P) — read-only")).toBeInTheDocument();
    // A CILO with no staged changes still reports its archived context read-only.
    expect(screen.getByText("PO-8 (archived): Opportunity (O) — read-only")).toBeInTheDocument();
  });

  it("reports a first-time assignment as Set to in the review dialog", async () => {
    const additionReview: CourseAlignmentReview = {
      scope: "PROFESSIONAL",
      geAlignmentMode: "ILO",
      courseId: COURSE_ID,
      before: [{ ciloId: CILO_ID, mappings: [] }],
      after: [{ ciloId: CILO_ID, mappings: [{ targetId: GO_ID, manifestation: "OPPORTUNITY" }] }],
      additions: [{ ciloId: CILO_ID, targetId: GO_ID, manifestation: "OPPORTUNITY" }],
      updates: [],
      removals: [],
      freshnessToken: "fresh",
      signature: "a".repeat(64),
    };
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review: additionReview });
    render(
      <CourseAlignmentEditor
        alignment={{
          ...pspAlignment,
          cilos: [
            { ...pspAlignment.cilos[0], mappings: [{ targetId: GO_ID, manifestation: null }] },
          ],
        }}
        prepareAction={prepareAction}
        commitAction={vi.fn()}
      />
    );

    const matrix = screen.getByTestId("manifestation-matrix");
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 1, PO 1, manifestation: Opportunity" })
    );
    fireEvent.click(screen.getByRole("button", { name: /Review 1 change/i }));
    expect(
      await screen.findByRole("heading", { name: "Review Course alignment changes" })
    ).toBeInTheDocument();
    expect(screen.getByText(/PO-1: Set to Opportunity \(O\)/)).toBeInTheDocument();
  });

  it("keeps the exact-diff review open while saving", async () => {
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review });
    type CommitResult = { success: true; changed: number; freshnessToken: string };
    let resolveCommit: (result: CommitResult) => void;
    const commitAction = vi.fn(
      () =>
        new Promise<CommitResult>((resolve) => {
          resolveCommit = resolve;
        })
    );
    renderEditor({ prepareAction, commitAction });
    stageTarget();
    fireEvent.click(screen.getByRole("button", { name: /Review 1 change/i }));
    await screen.findByRole("heading", { name: "Review Course alignment changes" });

    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));

    expect(
      screen.getByRole("heading", { name: "Review Course alignment changes" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    resolveCommit!({ success: true, changed: 1, freshnessToken: "fresh" });
    await waitFor(() => {
      expect(toastMessages).toContainEqual({
        kind: "success",
        message: "1 mapping change saved.",
      });
    });
    expect(pushMock).toHaveBeenCalledWith("/faculty/cilos");
  });

  it("offers the confirmation on a history traversal without the Navigation API", () => {
    const originalNavigation = Object.getOwnPropertyDescriptor(window, "navigation");
    const originalState = window.history.state;
    const originalUrl = window.location.href;
    // A same-URL entry keeps the first Back traversal inside the editor.
    Reflect.deleteProperty(window, "navigation");
    const pushState = vi.spyOn(window.history, "pushState");
    const historyGo = vi.spyOn(window.history, "go").mockImplementation(() => undefined);
    const { unmount } = render(
      <CourseAlignmentEditor alignment={alignment} prepareAction={vi.fn()} commitAction={vi.fn()} />
    );

    try {
      stageTarget();
      expect(pushState).toHaveBeenCalledTimes(1);
      act(() => {
        window.dispatchEvent(new PopStateEvent("popstate"));
      });

      expect(pushState).toHaveBeenCalledTimes(2);
      expect(historyGo).not.toHaveBeenCalled();
      expect(
        screen.getByRole("heading", { name: "Discard staged alignment changes?" })
      ).toBeInTheDocument();
      expect(screen.getByTestId("manifestation-matrix")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Discard and leave" }));
      expect(historyGo).toHaveBeenCalledWith(-2);
    } finally {
      unmount();
      historyGo.mockRestore();
      pushState.mockRestore();
      window.history.replaceState(originalState, "", originalUrl);
      if (originalNavigation) Object.defineProperty(window, "navigation", originalNavigation);
    }
  });

  it("requires confirmation before discarding a staged draft", () => {
    const prepareAction = vi.fn();
    const commitAction = vi.fn();
    renderEditor({ prepareAction, commitAction });
    stageTarget();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));

    expect(
      screen.getByRole("heading", { name: "Discard staged alignment changes?" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Discard draft" }));
    expect(screen.getByRole("button", { name: "Discard changes" })).toBeDisabled();
  });

  it("shows archived Institutional Outcome manifestations read-only", () => {
    render(
      <CourseAlignmentEditor
        alignment={{
          ...alignment,
          cilos: [
            {
              ...alignment.cilos[0],
              mappings: [{ targetId: ILO_ID, manifestation: "LEARNING" }],
            },
          ],
          targets: [],
          unavailableTargets: alignment.targets,
          freshnessToken: "freshness",
        }}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );

    expect(screen.getByTestId("archived-manifestation-rows")).toBeInTheDocument();
    expect(screen.getByText("ILO-1")).toBeInTheDocument();
    expect(screen.getByText("Learning (L)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Review 0 changes/i })).toBeDisabled();
  });

  it("confirms in-app before a dirty draft leaves through internal navigation", () => {
    renderEditor({ prepareAction: vi.fn(), commitAction: vi.fn() });
    stageTarget();
    const link = document.createElement("a");
    link.href = "/faculty/cilos";
    document.body.append(link);

    // The click is cancelled and the shared confirmation stands in for the
    // browser's native prompt, which cannot be shown on this route.
    fireEvent.click(link);

    expect(
      screen.getByRole("heading", { name: "Discard staged alignment changes?" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Discard and leave" })).toBeInTheDocument();
    // Staying keeps the staged draft.
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("button", { name: "Discard changes" })).toBeEnabled();
    link.remove();
  });

  it("holds the editor and offers the confirmation when history is traversed", () => {
    const originalNavigation = Object.getOwnPropertyDescriptor(window, "navigation");
    const navigateListeners: Array<(event: Event) => void> = [];
    Object.defineProperty(window, "navigation", {
      configurable: true,
      get: () => ({
        addEventListener: (type: string, listener: (event: Event) => void) => {
          if (type === "navigate") navigateListeners.push(listener);
        },
        removeEventListener: () => undefined,
      }),
    });

    try {
      renderEditor({ prepareAction: vi.fn(), commitAction: vi.fn() });
      stageTarget();

      // A cancelable same-document traversal is cancelled outright, so the
      // editor never unmounts and the draft survives the attempt.
      const traversal = new Event("navigate", { cancelable: true });
      Object.assign(traversal, {
        destination: { sameDocument: true, url: window.location.href },
        hashChange: false,
      });
      act(() => {
        navigateListeners.forEach((listener) => listener(traversal));
      });

      expect(traversal.defaultPrevented).toBe(true);
      expect(
        screen.getByRole("heading", { name: "Discard staged alignment changes?" })
      ).toBeInTheDocument();
      expect(screen.getByTestId("manifestation-matrix")).toBeInTheDocument();
    } finally {
      if (originalNavigation) Object.defineProperty(window, "navigation", originalNavigation);
      else Reflect.deleteProperty(window, "navigation");
    }
  });

  it.each([
    [
      "Safari / WebKit",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Safari/605.1.15",
    ],
    [
      "iOS standalone PWA (WKWebView)",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    ],
  ])(
    "uses the same-URL history fallback on %s even when window.navigation is present",
    (_label, userAgent) => {
      const originalNavigation = Object.getOwnPropertyDescriptor(window, "navigation");
      const originalUserAgent = Object.getOwnPropertyDescriptor(navigator, "userAgent");
      const originalState = window.history.state;
      const originalUrl = window.location.href;
      const addEventListener = vi.fn();
      Object.defineProperty(window, "navigation", {
        configurable: true,
        get: () => ({ addEventListener, removeEventListener: vi.fn() }),
      });
      Object.defineProperty(navigator, "userAgent", {
        configurable: true,
        get: () => userAgent,
      });

      const pushState = vi.spyOn(window.history, "pushState");
      const historyGo = vi.spyOn(window.history, "go").mockImplementation(() => undefined);
      const { unmount } = render(
        <CourseAlignmentEditor
          alignment={alignment}
          prepareAction={vi.fn()}
          commitAction={vi.fn()}
        />
      );

      try {
        stageTarget();
        expect(addEventListener).not.toHaveBeenCalled();
        expect(pushState).toHaveBeenCalledTimes(1);

        act(() => {
          window.dispatchEvent(new PopStateEvent("popstate"));
        });
        expect(
          screen.getByRole("heading", { name: "Discard staged alignment changes?" })
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Discard and leave" }));
        expect(historyGo).toHaveBeenCalledWith(-2);
      } finally {
        unmount();
        historyGo.mockRestore();
        pushState.mockRestore();
        window.history.replaceState(originalState, "", originalUrl);
        if (originalNavigation) Object.defineProperty(window, "navigation", originalNavigation);
        else Reflect.deleteProperty(window, "navigation");
        if (originalUserAgent) Object.defineProperty(navigator, "userAgent", originalUserAgent);
        else Reflect.deleteProperty(navigator, "userAgent");
      }
    }
  );

  it("preserves a stale draft and offers reload after a failed review", async () => {
    const prepareAction = vi.fn().mockResolvedValueOnce({
      success: false,
      error: "Course alignment changed after review. Reload and review the latest mappings.",
    });
    const commitAction = vi.fn();
    renderEditor({ prepareAction, commitAction });
    stageTarget();
    fireEvent.click(screen.getByRole("button", { name: /Review 1 change/i }));

    expect(
      await screen.findByText(
        "Course alignment changed after review. Reload and review the latest mappings."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload alignment" })).toBeEnabled();
  });

  it("names Common targets and shared assignment impact on desktop and mobile", () => {
    render(
      <CourseAlignmentEditor
        alignment={commonAlignment}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );
    expect(screen.getByText("Shared General Education mapping")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Map each CILO to at least one active Common PO from the shared catalog. Edits apply to every assignment of this course."
      )
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("manifestation-matrix")).getByText("COMMON-1")
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("manifestation-cards")).getByText("COMMON-1")
    ).toBeInTheDocument();
    expect(screen.queryByText(/active Institutional Outcome from/)).not.toBeInTheDocument();
  });

  it("shows Institutional Outcome columns and a shared-impact warning for General Education", () => {
    render(
      <CourseAlignmentEditor alignment={alignment} prepareAction={vi.fn()} commitAction={vi.fn()} />
    );

    expect(
      screen.getByText(
        "Map each CILO to at least one active Institutional Outcome from the college-wide catalog. Edits apply to every assignment of this course."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/apply to every active assignment using this shared Course/i)
    ).toBeInTheDocument();
    expect(screen.getByTestId("manifestation-matrix")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("manifestation-matrix")).getByRole("columnheader", {
        name: /ILO 1/,
      })
    ).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /PO 1/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Review 0 changes/i })).toBeDisabled();

    stageTarget();
    expect(screen.getByText("1 of 1 CILOs covered")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Review 1 change/i })).toBeEnabled();
  });

  it("renders the desktop matrix and mobile cards from the same draft", () => {
    const matrixAlignment: CourseAlignment = {
      ...pspAlignment,
      cilos: [
        {
          id: CILO_ID,
          description: "Apply core concepts",
          mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }],
        },
        { id: CILO_2_ID, description: "Design systems", mappings: [] },
      ],
      targets: [
        { id: GO_ID, code: "PO-1", description: "Think critically" },
        { id: GO_2_ID, code: "PO-2", description: "Communicate clearly" },
      ],
      readiness: "incomplete-mapping",
    };
    render(
      <CourseAlignmentEditor
        alignment={matrixAlignment}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );

    const matrix = screen.getByTestId("manifestation-matrix");
    expect(within(matrix).getByRole("columnheader", { name: /PO 1/ })).toBeInTheDocument();
    expect(within(matrix).getByRole("columnheader", { name: /PO 2/ })).toBeInTheDocument();
    expect(within(matrix).getByRole("rowheader", { name: /CILO 1/ })).toBeInTheDocument();
    expect(
      within(matrix).getByRole("button", { name: "CILO 1, PO 1, manifestation: Learning" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(matrix).getByRole("button", { name: "CILO 1, PO 2, manifestation: Opportunity" })
    ).toHaveAttribute("aria-pressed", "false");

    // The mobile cards render the same cells with letter-only buttons; the
    // accessible name still carries the full manifestation label.
    const cards = screen.getByTestId("manifestation-cards");
    expect(within(cards).getAllByText("L").length).toBeGreaterThan(0);
    expect(within(cards).getAllByText("Think critically").length).toBeGreaterThan(0);

    // Changing a cell in the matrix updates the same draft the cards read.
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 2, PO 2, manifestation: Practice" })
    );
    expect(
      within(matrix).getByRole("button", { name: "CILO 2, PO 2, manifestation: Practice" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(cards).getByRole("button", { name: "CILO 2, PO 2, manifestation: Practice" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("shows classified, remaining, and legacy-null pairs in the progress counter", () => {
    const matrixAlignment: CourseAlignment = {
      ...pspAlignment,
      cilos: [
        {
          id: CILO_ID,
          description: "Apply core concepts",
          mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }],
        },
        {
          id: CILO_2_ID,
          description: "Design systems",
          mappings: [{ targetId: GO_ID, manifestation: null }],
        },
      ],
      targets: [
        { id: GO_ID, code: "PO-1", description: "Think critically" },
        { id: GO_2_ID, code: "PO-2", description: "Communicate clearly" },
      ],
      readiness: "incomplete-mapping",
    };
    render(
      <CourseAlignmentEditor
        alignment={matrixAlignment}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );

    // 4 pairs: CILO1/PO-1 classified, CILO2/PO-1 legacy-null unanswered, PO-2 pairs unanswered.
    expect(screen.getByText(/1 of 4 relationships classified/)).toBeInTheDocument();
    expect(screen.getByText(/3 remaining/)).toBeInTheDocument();
    expect(
      screen.getByText(
        "Choose Learning, Practice, or Opportunity for every PO before reviewing this alignment."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Review 0 changes/i })).toBeDisabled();
  });

  it("updates the progress counter when a cell is classified and cleared", () => {
    const matrixAlignment: CourseAlignment = {
      ...pspAlignment,
      cilos: [
        {
          id: CILO_ID,
          description: "Apply core concepts",
          mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }],
        },
        { id: CILO_2_ID, description: "Design systems", mappings: [] },
      ],
      targets: [
        { id: GO_ID, code: "PO-1", description: "Think critically" },
        { id: GO_2_ID, code: "PO-2", description: "Communicate clearly" },
      ],
      readiness: "incomplete-mapping",
    };
    render(
      <CourseAlignmentEditor
        alignment={matrixAlignment}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );

    const matrix = screen.getByTestId("manifestation-matrix");
    expect(screen.getByText(/1 of 4 relationships classified/)).toBeInTheDocument();

    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 2, PO 2, manifestation: Practice" })
    );
    expect(screen.getByText(/2 of 4 relationships classified/)).toBeInTheDocument();
    expect(screen.getByText(/2 remaining/)).toBeInTheDocument();

    fireEvent.click(
      within(matrix).getByRole("button", { name: "Clear CILO 2, PO 2 manifestation" })
    );
    expect(screen.getByText(/1 of 4 relationships classified/)).toBeInTheDocument();
    expect(screen.getByText(/3 remaining/)).toBeInTheDocument();
  });

  it("reviews incomplete progress and commits through the review dialog", async () => {
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review: pspReview });
    const commitAction = vi
      .fn()
      .mockResolvedValue({ success: true, changed: 2, freshnessToken: "fresh-2" });
    const matrixAlignment: CourseAlignment = {
      ...pspAlignment,
      cilos: [
        {
          id: CILO_ID,
          description: "Apply core concepts",
          mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }],
        },
        { id: CILO_2_ID, description: "Design systems", mappings: [] },
      ],
      targets: [
        { id: GO_ID, code: "PO-1", description: "Think critically" },
        { id: GO_2_ID, code: "PO-2", description: "Communicate clearly" },
      ],
      readiness: "incomplete-mapping",
    };
    render(
      <CourseAlignmentEditor
        alignment={matrixAlignment}
        prepareAction={prepareAction}
        commitAction={commitAction}
      />
    );

    const matrix = screen.getByTestId("manifestation-matrix");
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 2, PO 1, manifestation: Practice" })
    );

    fireEvent.click(screen.getByRole("button", { name: /Review 1 change/i }));
    expect(
      await screen.findByRole("heading", { name: "Review Course alignment changes" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to editing" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    await waitFor(() => expect(commitAction).toHaveBeenCalled());
    await waitFor(() => {
      expect(toastMessages).toContainEqual({
        kind: "success",
        message: "2 mapping changes saved.",
      });
    });
    expect(pushMock).toHaveBeenCalledWith("/faculty/cilos");
  });

  it("allows review of incomplete progress with a publication warning", async () => {
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review: pspReview });
    const matrixAlignment: CourseAlignment = {
      ...pspAlignment,
      cilos: [
        {
          id: CILO_ID,
          description: "Apply core concepts",
          mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }],
        },
        { id: CILO_2_ID, description: "Design systems", mappings: [] },
      ],
      targets: [
        { id: GO_ID, code: "PO-1", description: "Think critically" },
        { id: GO_2_ID, code: "PO-2", description: "Communicate clearly" },
      ],
      readiness: "incomplete-mapping",
    };
    render(
      <CourseAlignmentEditor
        alignment={matrixAlignment}
        prepareAction={prepareAction}
        commitAction={vi.fn()}
      />
    );

    const matrix = screen.getByTestId("manifestation-matrix");
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 2, PO 1, manifestation: Practice" })
    );
    expect(screen.getByRole("button", { name: /Review 1 change/i })).toBeEnabled();
    expect(screen.getByText(/Publication stays blocked/)).toBeInTheDocument();
  });
  it("reviews a complete alignment", async () => {
    const prepareAction = vi.fn().mockResolvedValue({ success: true, review: pspReview });
    const matrixAlignment: CourseAlignment = {
      ...pspAlignment,
      cilos: [
        {
          id: CILO_ID,
          description: "Apply core concepts",
          mappings: [{ targetId: GO_ID, manifestation: "LEARNING" }],
        },
        { id: CILO_2_ID, description: "Design systems", mappings: [] },
      ],
      targets: [
        { id: GO_ID, code: "PO-1", description: "Think critically" },
        { id: GO_2_ID, code: "PO-2", description: "Communicate clearly" },
      ],
      readiness: "incomplete-mapping",
    };
    render(
      <CourseAlignmentEditor
        alignment={matrixAlignment}
        prepareAction={prepareAction}
        commitAction={vi.fn()}
      />
    );
    const matrix = screen.getByTestId("manifestation-matrix");
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 1, PO 2, manifestation: Opportunity" })
    );
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 2, PO 1, manifestation: Practice" })
    );
    fireEvent.click(
      within(matrix).getByRole("button", { name: "CILO 2, PO 2, manifestation: Learning" })
    );

    expect(screen.getByRole("button", { name: /Review 3 changes/i })).toBeEnabled();
    expect(
      screen.queryByText(
        "Choose Learning, Practice, or Opportunity for all POs before reviewing this alignment."
      )
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Review 3 changes/i }));
    expect(
      await screen.findByRole("heading", { name: "Review Course alignment changes" })
    ).toBeInTheDocument();
    expect(prepareAction).toHaveBeenCalledWith({
      courseId: COURSE_ID,
      desired: [
        {
          ciloId: CILO_ID,
          mappings: [
            { targetId: GO_ID, manifestation: "LEARNING" },
            { targetId: GO_2_ID, manifestation: "OPPORTUNITY" },
          ],
        },
        {
          ciloId: CILO_2_ID,
          mappings: [
            { targetId: GO_ID, manifestation: "PRACTICE" },
            { targetId: GO_2_ID, manifestation: "LEARNING" },
          ],
        },
      ],
      freshnessToken: "freshness",
    });
  });

  it("shows an explicit empty state when the Program has no active POs", () => {
    render(
      <CourseAlignmentEditor
        alignment={{ ...pspAlignment, targets: [], readiness: "incomplete-mapping" }}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );

    expect(
      screen.getByText("No Program Outcomes have been defined for this program.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("A Program Head must create POs before Course alignment can be completed.")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("manifestation-matrix")).toBeNull();
    expect(screen.queryByTestId("manifestation-cards")).toBeNull();
    expect(screen.getByRole("button", { name: /Review 0 changes/i })).toBeDisabled();
  });

  it("shows the no-CILO empty state for Professional Courses", () => {
    render(
      <CourseAlignmentEditor
        alignment={{ ...pspAlignment, cilos: [], readiness: "missing-cilos" }}
        prepareAction={vi.fn()}
        commitAction={vi.fn()}
      />
    );

    expect(screen.getByText("No active CILOs")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Manage CILOs" })).toBeEnabled();
  });

  it("renders the General Education manifestation matrix", () => {
    render(
      <CourseAlignmentEditor alignment={alignment} prepareAction={vi.fn()} commitAction={vi.fn()} />
    );

    expect(screen.getByTestId("manifestation-matrix")).toBeInTheDocument();
    expect(screen.getByTestId("manifestation-cards")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("manifestation-matrix")).getByRole("button", {
        name: "CILO 1, ILO 1, manifestation: Learning",
      })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save progress" })).toBeNull();
  });
});
