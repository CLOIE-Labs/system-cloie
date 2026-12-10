import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { StudentSection, YearLevel } from "@prisma/client";
import { prisma } from "../../src/lib/db/prisma";
import {
  listTemplateLikertQuestions,
  type TemplateStructure,
} from "../../src/features/instruments/types";
import { E2E_CONTRACT, type FixtureData } from "./contract";

export const FIXTURE_DATA_PATH = join(__dirname, "..", ".fixture-data.json");

export type { FixtureData } from "./contract";
function assertContract(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Fixture contract violation: ${message}`);
  }
}

async function findProgramByCode(code: string) {
  const program = await prisma.program.findUnique({ where: { code } });
  assertContract(program, `missing seeded program "${code}"`);
  return { id: program!.id, code: program!.code };
}

/**
 * Locates a seeded Course Assignment by its deterministic seed definition
 * inside the ACTIVE academic period. The assignment id itself is a runtime
 * navigation handle, not an identifier under test.
 */
async function findCourseAssignmentByDefinition(definition: {
  courseCode: string;
  programCode: string;
  yearLevel: string;
  section: string;
}) {
  const assignment = await prisma.courseAssignment.findFirst({
    where: {
      is_active: true,
      term_instance: { status: "ACTIVE" },
      course: { code: definition.courseCode },
      program: { code: definition.programCode },
      year_level: definition.yearLevel as YearLevel,
      section: definition.section as StudentSection,
    },
    select: {
      id: true,
      faculty: { select: { id: true } },
      course: { select: { code: true } },
      program: { select: { code: true } },
      course_bound_evaluations: {
        where: { published_at: { not: null } },
        select: { id: true },
        take: 1,
      },
    },
  });
  assertContract(
    assignment,
    `missing seeded Course assignment ${definition.courseCode} ${definition.programCode} ${definition.yearLevel} ${definition.section}`
  );
  return {
    id: assignment!.id,
    courseCode: assignment!.course.code,
    programCode: assignment!.program.code,
    facultyId: assignment!.faculty.id,
    hasPublishedEvaluation: assignment!.course_bound_evaluations.length > 0,
  };
}

async function findSubmittedResponse(courseBoundEvaluationId: string, deploymentName: string) {
  const response = await prisma.response.findFirst({
    where: { status: "SUBMITTED", assignment: { course_bound_id: courseBoundEvaluationId } },
    orderBy: { submitted_at: "asc" },
    select: { id: true, assignment: { select: { respondent: { select: { name: true } } } } },
  });
  assertContract(response, `missing SUBMITTED response for "${deploymentName}"`);
  return {
    id: response!.id,
    respondentName: response!.assignment.respondent.name,
  };
}

async function verifySeededIdentity(
  contract: { id: string; email: string; name?: string },
  expectedRole: string
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: contract.id } });
  assertContract(user, `missing seeded SystemRole user ${contract.id} (${contract.email})`);
  assertContract(
    user?.email === contract.email,
    `seeded user ${contract.email} email drift: got "${user?.email}"`
  );
  if (contract.name !== undefined) {
    assertContract(
      user?.name === contract.name,
      `seeded user ${contract.email} name drift: got "${user?.name}"`
    );
  }
  const userRole = await prisma.userRole.findFirst({ where: { user_id: contract.id } });
  assertContract(
    userRole?.role === expectedRole,
    `seeded user ${contract.email} role is not ${expectedRole} (got "${userRole?.role}")`
  );
}

/**
 * Course-bound publication fixture (issue #546): the demo Faculty owns a
 * Course-bound template bound to GESTECH with every active GESTECH CILO
 * assigned to one Likert question, and an active unpublished Course
 * Assignment (GESTECH BSBA EVENING) whose roster carries exactly the two
 * seeded students. The publication journey writes the deployment through the
 * real service; the contract only verifies the pristine seed state the
 * journey depends on (no published evaluation, exact roster, complete
 * bindings).
 */
// fallow-ignore-next-line complexity
async function verifyPublicationFixture(): Promise<{
  publicationTemplate: { id: string; code: string; name: string };
  publicationTarget: { id: string; courseCode: string; programCode: string };
}> {
  const contract = E2E_CONTRACT;

  const template = await prisma.instrumentTemplate.findUnique({
    where: { code: contract.facultyPublicationTemplate.code },
    select: {
      id: true,
      code: true,
      name: true,
      is_active: true,
      template_type: true,
      faculty_owner_id: true,
      bound_course: { select: { code: true } },
    },
  });
  assertContract(
    template,
    `missing seeded Faculty publication template "${contract.facultyPublicationTemplate.code}"`
  );
  assertContract(
    template?.name === contract.facultyPublicationTemplate.name,
    `Faculty publication template name drift: expected "${contract.facultyPublicationTemplate.name}", got "${template?.name}"`
  );
  assertContract(
    template?.faculty_owner_id === E2E_CONTRACT.demoFaculty.id,
    `Faculty publication template must be owned by ${E2E_CONTRACT.demoFaculty.email}`
  );
  assertContract(
    template?.is_active === true && template.bound_course?.code === "GESTECH",
    `Faculty publication template must be active and bound to GESTECH`
  );
  // One CILO may evidence several Likert questions (issue #626), so the binding
  // count exceeds the CILO count: the invariants are full CILO coverage, at most
  // one CILO per question, and the pinned reused pair.
  const templateBindings = await prisma.instrumentTemplateCiloQuestionBinding.findMany({
    where: { template_id: template!.id },
    select: { cilo_id: true, section_key: true, item_key: true, question_prompt_snapshot: true },
  });
  assertContract(
    templateBindings.length === contract.facultyPublicationTemplate.questionBindingCount,
    `Faculty publication template binding drift: expected ${contract.facultyPublicationTemplate.questionBindingCount} CILO question bindings, got ${templateBindings.length}`
  );
  const boundQuestionKeys = new Set(
    templateBindings.map((binding) => `${binding.section_key}:${binding.item_key}`)
  );
  assertContract(
    boundQuestionKeys.size === templateBindings.length,
    `Faculty publication template binds a question to more than one CILO: ${templateBindings.length} bindings over ${boundQuestionKeys.size} question(s)`
  );
  const coveredCiloIds = new Set(templateBindings.flatMap((binding) => binding.cilo_id ?? []));
  assertContract(
    coveredCiloIds.size === contract.facultyPublicationTemplate.ciloCount,
    `Faculty publication template CILO drift: expected ${contract.facultyPublicationTemplate.ciloCount} covered CILOs, got ${coveredCiloIds.size}`
  );
  const gestechCilos = await prisma.cILO.findMany({
    where: { course: { code: "GESTECH" }, is_active: true },
    select: { id: true },
  });
  assertContract(
    gestechCilos.length === contract.facultyPublicationTemplate.ciloCount &&
      gestechCilos.every((cilo) => coveredCiloIds.has(cilo.id)),
    `Faculty publication template must bind every active GESTECH CILO; covered ${coveredCiloIds.size} of ${gestechCilos.length}`
  );
  const reusedBinding = templateBindings.find(
    (binding) =>
      binding.section_key === contract.facultyPublicationTemplate.reusedCiloQuestions.sectionKey &&
      binding.item_key === contract.facultyPublicationTemplate.reusedCiloQuestions.itemKey
  );
  assertContract(
    reusedBinding?.question_prompt_snapshot ===
      contract.facultyPublicationTemplate.reusedCiloQuestions.prompt,
    `Faculty publication template reused-CILO question drift: expected "${contract.facultyPublicationTemplate.reusedCiloQuestions.prompt}", got "${reusedBinding?.question_prompt_snapshot}"`
  );
  const firstCiloBindings = templateBindings.filter(
    (binding) => binding.cilo_id !== null && binding.cilo_id === reusedBinding?.cilo_id
  );
  assertContract(
    firstCiloBindings.length === 2,
    `Faculty publication template must evidence one CILO with two Likert questions, got ${firstCiloBindings.length}`
  );

  const target = await findCourseAssignmentByDefinition(contract.publicationTarget);
  assertContract(
    target.facultyId === E2E_CONTRACT.demoFaculty.id,
    `GESTECH BSBA EVENING must be owned by ${E2E_CONTRACT.demoFaculty.email} for the publication journey`
  );
  assertContract(
    !target.hasPublishedEvaluation,
    "GESTECH BSBA EVENING must have no published evaluation so the publication journey owns the write"
  );

  const memberships = await prisma.courseAssignmentMembership.findMany({
    where: { course_assignment_id: target.id, is_active: true },
    select: { student_user_id: true },
  });
  const memberIds = new Set(memberships.map((m) => m.student_user_id));
  const expectedMemberIds = contract.publicationStudents.map((student) => student.id);
  assertContract(
    memberIds.size === expectedMemberIds.length &&
      expectedMemberIds.every((id) => memberIds.has(id)),
    `GESTECH BSBA EVENING roster must start from the pristine seed (expected only ${expectedMemberIds.join(", ")}). Re-seed the disposable database before re-running the e2e suite.`
  );

  return {
    publicationTemplate: { id: template!.id, code: template!.code, name: template!.name },
    publicationTarget: {
      id: target.id,
      courseCode: target.courseCode,
      programCode: target.programCode,
    },
  };
}

/**
 * Relaxed PO binding gate fixtures (issue #625, ADR 0025): the BSIT-owned
 * alumni tool carries exactly one unbound Likert question, and the
 * institutional exit-survey baseline carries none at all. The publish
 * journeys assert that the publish step names those questions.
 */
// fallow-ignore-next-line complexity
async function verifyPoBindingGateFixtures(): Promise<void> {
  const contract = E2E_CONTRACT;

  const partial = await prisma.instrumentTemplate.findUnique({
    where: { code: contract.programWidePartialMapping.templateCode },
    select: {
      id: true,
      name: true,
      is_active: true,
      template_type: true,
      program: { select: { code: true } },
      structure: true,
    },
  });
  assertContract(
    partial?.name === contract.programWidePartialMapping.templateName,
    `PO binding gate fixture name drift: expected "${contract.programWidePartialMapping.templateName}", got "${partial?.name}"`
  );
  assertContract(
    partial?.is_active === true &&
      partial.template_type === "PROGRAM_WIDE" &&
      partial.program?.code === "BSIT",
    `"${contract.programWidePartialMapping.templateName}" must be an active PROGRAM_WIDE BSIT template`
  );

  const likertQuestions = listTemplateLikertQuestions(
    partial!.structure as unknown as TemplateStructure
  );
  assertContract(
    likertQuestions.length === contract.programWidePartialMapping.likertCount,
    `PO binding gate fixture Likert count drift: expected ${contract.programWidePartialMapping.likertCount}, got ${likertQuestions.length}`
  );
  const bindings = await prisma.instrumentTemplatePoQuestionBinding.findMany({
    where: { template_id: partial!.id },
    select: { section_key: true, item_key: true },
  });
  assertContract(
    bindings.length === contract.programWidePartialMapping.boundQuestionCount,
    `PO binding gate fixture binding drift: expected ${contract.programWidePartialMapping.boundQuestionCount}, got ${bindings.length}`
  );
  const unbound = likertQuestions.filter(
    (question) =>
      !bindings.some(
        (binding) =>
          binding.section_key === question.sectionKey && binding.item_key === question.itemKey
      )
  );
  assertContract(
    unbound.length === 1 && unbound[0]!.prompt === contract.programWidePartialMapping.unboundPrompt,
    `PO binding gate fixture must leave exactly "${contract.programWidePartialMapping.unboundPrompt}" unbound, got ${unbound.length} unbound question(s)`
  );

  const baseline = await prisma.instrumentTemplate.findUnique({
    where: { code: contract.programWideUnboundBaseline.templateCode },
    select: {
      id: true,
      name: true,
      is_active: true,
      template_type: true,
      program_id: true,
      structure: true,
    },
  });
  assertContract(
    baseline !== null &&
      baseline.name === contract.programWideUnboundBaseline.templateName &&
      baseline.is_active &&
      baseline.template_type === "PROGRAM_WIDE" &&
      baseline.program_id === null,
    `"${contract.programWideUnboundBaseline.templateName}" must be an active institution-owned PROGRAM_WIDE baseline`
  );
  const baselineLikertQuestions = listTemplateLikertQuestions(
    baseline!.structure as unknown as TemplateStructure
  );
  assertContract(
    baselineLikertQuestions.length === contract.programWideUnboundBaseline.likertCount,
    `Unbound baseline Likert count drift: expected ${contract.programWideUnboundBaseline.likertCount}, got ${baselineLikertQuestions.length}`
  );
  const baselineBindings = await prisma.instrumentTemplatePoQuestionBinding.count({
    where: { template_id: baseline!.id },
  });
  assertContract(
    baselineBindings === 0,
    `"${contract.programWideUnboundBaseline.templateName}" must carry no PO bindings, got ${baselineBindings}`
  );
}

async function verifyIdentities(): Promise<void> {
  await verifySeededIdentity(E2E_CONTRACT.demoPh, "PROGRAM_HEAD");
  await verifySeededIdentity(E2E_CONTRACT.beedPh, "PROGRAM_HEAD");
  await verifySeededIdentity(E2E_CONTRACT.demoFaculty, "FACULTY");
  await verifySeededIdentity(E2E_CONTRACT.demoSecretary, "SECRETARY");
  await verifySeededIdentity(E2E_CONTRACT.demoDean, "DEAN");
  await verifySeededIdentity(E2E_CONTRACT.demoGenEd, "GEN_ED_COORDINATOR");
  await verifySeededIdentity(E2E_CONTRACT.demoStudent, "STUDENT");
  await verifySeededIdentity(E2E_CONTRACT.mobileStudent, "STUDENT");
  await verifySeededIdentity(E2E_CONTRACT.demoAlumni, "ALUMNI");
  await verifySeededIdentity(E2E_CONTRACT.demoIndustry, "INDUSTRY_PARTNER");
  // Coordinator has no Program assignment: the GE scope is college-wide via Course.course_scope, not a portfolio table or nullable program_id.
  const genEdAssignments = await prisma.programHeadAssignment.findMany({
    where: { program_head_id: E2E_CONTRACT.demoGenEd.id, is_active: true },
  });
  assertContract(
    genEdAssignments.length === 0,
    `General Education Coordinator ${E2E_CONTRACT.demoGenEd.email} must have no active ProgramHeadAssignment (college-wide scope via course_scope, not program_id); got ${genEdAssignments.length}`
  );
}
async function verifyAcademicPeriods(): Promise<{
  active: { id: string; schoolYearId: string; status: string };
  planned: { id: string; schoolYearId: string; status: string };
  completed: { id: string; schoolYearId: string; status: string };
}> {
  const discovered: Record<string, { id: string; schoolYearId: string; status: string }> = {};
  for (const [key, definition] of Object.entries(E2E_CONTRACT.academicPeriods) as Array<
    [
      keyof typeof E2E_CONTRACT.academicPeriods,
      (typeof E2E_CONTRACT.academicPeriods)[keyof typeof E2E_CONTRACT.academicPeriods],
    ]
  >) {
    const row = await prisma.academicTermInstance.findFirst({
      where: {
        school_year: { code: definition.schoolYearCode },
        semester: definition.semester as never,
        term: definition.term as never,
      },
      select: {
        id: true,
        status: true,
        school_year_id: true,
        semester: true,
        term: true,
        school_year: { select: { code: true } },
      },
    });
    assertContract(
      row,
      `missing seeded academic period ${key} (${definition.schoolYearCode} ${definition.semester} ${definition.term})`
    );
    assertContract(
      row?.status === definition.status,
      `academic period ${key} status drift: expected ${definition.status}, got ${row?.status}`
    );
    discovered[key] = { id: row!.id, schoolYearId: row!.school_year_id, status: row!.status };
  }
  return {
    active: discovered.active,
    planned: discovered.planned,
    completed: discovered.completed,
  };
}

/**
 * Student lifecycle fixture (issue #544): the GESTECH zero-response
 * evaluation and both journey students' assignments. The GESTECH deployment
 * window is rolling by fixture design (see `prisma/seed/fixtures/evaluations.ts`),
 * so the contract verifies the window is open at setup time instead of
 * pinning a calendar date. Both assignments must start with NO response —
 * the journey owns the draft→submitted mutation, and the Program Head
 * zero-response empty-state journey (empty-states.spec.ts) depends on that
 * initial state.
 *
 * Global setup only verifies this contract. It never deletes response data.
 * Re-run the deterministic seed before repeating the browser suite against
 * the same disposable database.
 */
async function verifyStudentLifecycleFixture(): Promise<{
  gestechAssignment: { id: string };
  gestechMobileAssignment: { id: string };
}> {
  const contract = E2E_CONTRACT;

  const gestechEval = await prisma.courseBoundEvaluation.findUnique({
    where: { id: contract.gestechEval.id },
  });
  assertContract(
    gestechEval,
    `missing seeded Course-bound evaluation "${contract.gestechEval.title}" (${contract.gestechEval.id})`
  );
  assertContract(
    gestechEval?.deployment_name === contract.gestechEval.title,
    `Course-bound evaluation ${contract.gestechEval.id} title drift: got "${gestechEval?.deployment_name}"`
  );
  assertContract(
    gestechEval?.status === "ACTIVE",
    `Course-bound evaluation ${contract.gestechEval.id} is not ACTIVE (got "${gestechEval?.status}")`
  );
  const now = new Date();
  assertContract(
    gestechEval?.activation_at !== null && gestechEval.activation_at.getTime() <= now.getTime(),
    `Course-bound evaluation ${contract.gestechEval.id} activation window is not open at setup time`
  );
  assertContract(
    gestechEval?.deadline_at !== null && gestechEval.deadline_at.getTime() >= now.getTime(),
    `Course-bound evaluation ${contract.gestechEval.id} deadline has passed at setup time`
  );

  const gestechAssignment = await prisma.evaluationAssignment.findFirst({
    where: { course_bound_id: contract.gestechEval.id, respondent_id: contract.demoStudent.id },
  });
  assertContract(
    gestechAssignment,
    `missing GESTECH assignment for ${contract.demoStudent.email} (${contract.demoStudent.id})`
  );

  // The second GESTECH deployment is the BSIT AFTERNOON cohort, isolated
  // from the published MORNING cohort. Its id is a runtime handle.
  const gestechMobileEval = await prisma.courseBoundEvaluation.findUnique({
    where: { id: contract.gestechMobileEval.id },
  });
  assertContract(
    gestechMobileEval,
    `missing seeded Course-bound evaluation "${contract.gestechEval.title}" for the mobile cohort`
  );

  const gestechMobileAssignment = await prisma.evaluationAssignment.findFirst({
    where: { course_bound_id: gestechMobileEval!.id, respondent_id: contract.mobileStudent.id },
  });
  assertContract(
    gestechMobileAssignment,
    `missing GESTECH assignment for ${contract.mobileStudent.email} (${contract.mobileStudent.id})`
  );
  const existingResponses = await prisma.response.count({
    where: { assignment_id: { in: [gestechAssignment.id, gestechMobileAssignment.id] } },
  });
  assertContract(
    existingResponses === 0,
    `GESTECH assignments must start with no response (zero-response fixture), found ${existingResponses} response rows. Re-seed the disposable database before re-running the e2e suite.`
  );

  return {
    gestechAssignment: { id: gestechAssignment.id },
    gestechMobileAssignment: { id: gestechMobileAssignment.id },
  };
}

/**
 * ADR 0040 shared GE Common PO alignment fixture: GESTECH is Common-mode with
 * exactly the reviewed CILO→Common mappings, and holds active assignments in
 * two programs this term so the sharing journey can prove one course-owned
 * mapping set. Read-only; the journey never mutates these rows.
 */
async function verifyGeCommonAlignmentFixture(): Promise<{
  courseId: string;
  commonOutcomeCodes: string[];
}> {
  const contract = E2E_CONTRACT.geCommonAlignment;
  const course = await prisma.course.findUnique({
    where: { code: contract.courseCode },
    select: {
      id: true,
      ge_alignment_mode: true,
      cilos: {
        where: { is_active: true },
        select: {
          description: true,
          cilo_common_po_mappings: {
            select: {
              manifestation: true,
              common_outcome: { select: { code: true, is_active: true } },
            },
          },
        },
      },
      course_assignments: {
        where: { is_active: true, term_instance: { status: "ACTIVE" } },
        select: { program: { select: { code: true } }, faculty: { select: { email: true } } },
      },
    },
  });
  assertContract(course, `missing seeded GE Common course "${contract.courseCode}"`);
  assertContract(
    course!.ge_alignment_mode === "COMMON_PO",
    `GE course ${contract.courseCode} must be Common PO aligned for the sharing journey`
  );
  assertContract(
    course!.cilos.length === contract.ciloCount,
    `GE course ${contract.courseCode} must keep exactly ${contract.ciloCount} active CILOs`
  );
  for (const expected of contract.mappings) {
    const cilos = course!.cilos.filter((cilo) => cilo.description === expected.ciloDescription);
    assertContract(
      cilos.length === 1,
      `GE ${contract.courseCode} must have exactly one active CILO "${expected.ciloDescription}"`
    );
    const [mapping] = cilos[0]!.cilo_common_po_mappings;
    assertContract(
      cilos[0]!.cilo_common_po_mappings.length === 1 &&
        mapping?.common_outcome.code === expected.commonOutcomeCode &&
        mapping.common_outcome.is_active &&
        mapping.manifestation === expected.manifestation,
      `GE ${contract.courseCode} CILO "${expected.ciloDescription}" must map only to ${expected.commonOutcomeCode} with ${expected.manifestation}`
    );
  }
  for (const reader of contract.readers) {
    const assignment = course!.course_assignments.find(
      (entry) =>
        entry.program.code === reader.programCode && entry.faculty.email === reader.facultyEmail
    );
    assertContract(
      assignment,
      `GE ${contract.courseCode} must keep an active ${reader.programCode} assignment for ${reader.facultyEmail}`
    );
  }
  return {
    courseId: course!.id,
    commonOutcomeCodes: [
      ...new Set(
        course!.cilos.flatMap((cilo) =>
          cilo.cilo_common_po_mappings.map((entry) => entry.common_outcome.code)
        )
      ),
    ].sort(),
  };
}

async function verifyDeployments(): Promise<{
  courseEvaluation: { id: string; deployment_name: string };
  bottomUpEvaluation: { id: string; deployment_name: string };
  centralEvaluation: { id: string; deployment_name: string };
}> {
  const contract = E2E_CONTRACT;
  const courseEvaluation = await prisma.courseBoundEvaluation.findUnique({
    where: { id: contract.deployments.courseEvaluation.id },
  });
  assertContract(
    courseEvaluation,
    `missing seeded Course-bound evaluation "${contract.deployments.courseEvaluation.title}" (${contract.deployments.courseEvaluation.id})`
  );
  assertContract(
    courseEvaluation?.deployment_name === contract.deployments.courseEvaluation.title,
    `Course-bound evaluation ${contract.deployments.courseEvaluation.id} title drift: got "${courseEvaluation?.deployment_name}"`
  );

  const bottomUpEvaluation = await prisma.courseBoundEvaluation.findUnique({
    where: { id: contract.deployments.bottomUpEvaluation.id },
  });
  assertContract(
    bottomUpEvaluation,
    `missing seeded Course-bound evaluation "${contract.deployments.bottomUpEvaluation.title}" (${contract.deployments.bottomUpEvaluation.id})`
  );
  assertContract(
    bottomUpEvaluation?.deployment_name === contract.deployments.bottomUpEvaluation.title,
    `Course-bound evaluation ${contract.deployments.bottomUpEvaluation.id} title drift: got "${bottomUpEvaluation?.deployment_name}"`
  );

  const centralEvaluation = await prisma.centralDeployment.findUnique({
    where: { id: contract.deployments.centralEvaluation.id },
  });
  assertContract(
    centralEvaluation,
    `missing seeded Central deployment "${contract.deployments.centralEvaluation.title}" (${contract.deployments.centralEvaluation.id})`
  );
  assertContract(
    centralEvaluation?.deployment_name === contract.deployments.centralEvaluation.title,
    `Central deployment ${contract.deployments.centralEvaluation.id} title drift: got "${centralEvaluation?.deployment_name}"`
  );

  return { courseEvaluation, bottomUpEvaluation, centralEvaluation };
}

async function verifyResponseExpectations(
  courseResponse: { id: string; respondentName: string },
  bottomUpResponse: { id: string; respondentName: string }
): Promise<void> {
  const contract = E2E_CONTRACT;
  assertContract(
    courseResponse.respondentName === contract.courseResponse.respondentName,
    `IT201 response respondent drift: expected "${contract.courseResponse.respondentName}", got "${courseResponse.respondentName}"`
  );
  assertContract(
    bottomUpResponse.respondentName === contract.bottomUpResponse.respondentName,
    `ITRES1 response respondent drift: expected "${contract.bottomUpResponse.respondentName}", got "${bottomUpResponse.respondentName}"`
  );

  const quantitativeContract = contract.courseResponse.quantitative[0];
  const quantitativeItem = await prisma.quantitativeResponseItem.findFirst({
    where: {
      response_id: courseResponse.id,
      section_key: "cilo-items",
      item_key: "cilo-attainment-1",
    },
  });
  assertContract(
    quantitativeItem?.rating_value === quantitativeContract.rating,
    `IT201 response rating drift: expected "${quantitativeContract.rating}" for "${quantitativeContract.prompt}", got "${quantitativeItem?.rating_value}"`
  );

  const promptBinding = await prisma.courseBoundCiloQuestionBinding.findFirst({
    where: {
      course_bound_evaluation_id: contract.deployments.courseEvaluation.id,
      section_key: "cilo-items",
      item_key: "cilo-attainment-1",
    },
  });
  assertContract(
    promptBinding?.question_prompt_snapshot === quantitativeContract.prompt,
    `IT201 question prompt drift: expected "${quantitativeContract.prompt}", got "${promptBinding?.question_prompt_snapshot}"`
  );

  const qualitativeContract = contract.courseResponse.qualitative[0];
  const qualitativeItem = await prisma.qualitativeResponseItem.findFirst({
    where: {
      response_id: courseResponse.id,
      section_key: "qualitative",
      prompt_key: "qualitative-1",
    },
  });
  assertContract(
    qualitativeItem?.text_content === qualitativeContract.text,
    `IT201 qualitative answer drift: expected "${qualitativeContract.text}", got "${qualitativeItem?.text_content}"`
  );
}

async function verifyPoEvidenceLink(programId: string): Promise<string> {
  const contract = E2E_CONTRACT;
  const poLinkContract = contract.bottomUpResponse.poLinks[0];
  const firstBinding = await prisma.courseBoundCiloQuestionBinding.findFirst({
    where: { course_bound_evaluation_id: contract.deployments.bottomUpEvaluation.id },
    orderBy: { item_key: "asc" },
    select: { cilo: { select: { id: true, description: true } } },
  });
  assertContract(
    firstBinding?.cilo?.description === poLinkContract.ciloLabel,
    `ITRES1 bottom-up CILO label drift: expected "${poLinkContract.ciloLabel}", got "${firstBinding?.cilo?.description}"`
  );
  const poMapping = firstBinding?.cilo
    ? await prisma.cILOMapping.findFirst({
        where: { cilo_id: firstBinding.cilo.id, po: { code: poLinkContract.poCode } },
      })
    : null;
  assertContract(
    poMapping,
    `missing bottom-up PO evidence link: "${poLinkContract.poCode}" not mapped for "${contract.deployments.bottomUpEvaluation.title}"`
  );

  // Discover the reviewed PO's runtime handle so the journey can assert the
  // exact evidence link without deriving the expected poId from the read
  // under test. The poCode is the reviewed contract; poId is the handle.
  const po = await prisma.pO.findUnique({
    where: { program_id_code: { program_id: programId, code: poLinkContract.poCode } },
  });
  assertContract(po, `missing seeded PO "${poLinkContract.poCode}"`);
  return po.id;
}

async function verifySecretaryAssignmentFixtures(): Promise<void> {
  const contract = E2E_CONTRACT.secretaryAssignments;
  await verifySeededIdentity(contract.faculty, "FACULTY");
  for (const code of contract.courseCodes) {
    const course = await prisma.course.findUnique({ where: { code } });
    assertContract(course?.is_active, `Secretary assignment fixture Course ${code} must be active`);
    const existing = await prisma.courseAssignment.count({
      where: {
        course: { code },
        program: { code: contract.programCode },
        term_instance: { status: "ACTIVE" },
        year_level: contract.yearLevel as YearLevel,
        section: contract.section as StudentSection,
      },
    });
    assertContract(existing === 0, `Secretary assignment target ${code} must be unused`);
  }
}

export default async function globalSetup(): Promise<void> {
  await Promise.all(E2E_CONTRACT.deanAnalytics.programCodes.map(findProgramByCode));
  await verifyIdentities();
  await verifySecretaryAssignmentFixtures();
  const [deployments, academicPeriods] = await Promise.all([
    verifyDeployments(),
    verifyAcademicPeriods(),
  ]);

  const [bsit, beed] = await Promise.all([findProgramByCode("BSIT"), findProgramByCode("BEED")]);

  const [gestechBsba, gestechBsit, itres1Afternoon, mm201] = await Promise.all([
    findCourseAssignmentByDefinition(E2E_CONTRACT.rosterAssignments.gestechBsba),
    findCourseAssignmentByDefinition(E2E_CONTRACT.rosterAssignments.gestechBsit),
    findCourseAssignmentByDefinition(E2E_CONTRACT.rosterAssignments.itres1Afternoon),
    findCourseAssignmentByDefinition(E2E_CONTRACT.rosterAssignments.mm201),
  ]);

  // Roster-mutation preflight (issue #545): the mutation target must be owned
  // by the demo Faculty and unlocked; the unowned and locked assignments must
  // keep their expected states so the journey can prove ownership and lock.
  assertContract(
    gestechBsba.facultyId === E2E_CONTRACT.demoFaculty.id,
    `GESTECH BSBA MORNING must be owned by ${E2E_CONTRACT.demoFaculty.email} for the mutation journey`
  );
  assertContract(
    !gestechBsba.hasPublishedEvaluation,
    "GESTECH BSBA MORNING must have no published evaluation so the roster is mutable"
  );
  assertContract(
    itres1Afternoon.facultyId === E2E_CONTRACT.demoFaculty.id,
    `ITRES1 BSIT AFTERNOON must be owned by ${E2E_CONTRACT.demoFaculty.email}`
  );
  assertContract(
    gestechBsit.facultyId === E2E_CONTRACT.demoFaculty.id && gestechBsit.hasPublishedEvaluation,
    "GESTECH BSIT MORNING must be owned by the demo Faculty and have a published evaluation"
  );
  assertContract(
    mm201.facultyId !== E2E_CONTRACT.demoFaculty.id,
    `MM201 BSBA MORNING must not be owned by ${E2E_CONTRACT.demoFaculty.email}`
  );

  // The mutation journeys assert deterministic outcomes against the seeded
  // roster. A previous e2e run against the same database leaves mutations
  // behind, so require the pristine seeded membership (re-seed the disposable
  // database before re-running the suite — CI seeds fresh per job).
  const seededMemberships = await prisma.courseAssignmentMembership.findMany({
    where: {
      course_assignment_id: gestechBsba.id,
      is_active: true,
    },
    select: { student_user_id: true },
  });
  const seededStudentIds = new Set(
    seededMemberships.map((membership) => membership.student_user_id)
  );
  const expectedSeedStudentIds = [
    E2E_CONTRACT.rosterStudents.alreadyActive.id,
    E2E_CONTRACT.rosterStudents.suggested.id,
  ];
  assertContract(
    seededStudentIds.size === expectedSeedStudentIds.length &&
      expectedSeedStudentIds.every((id) => seededStudentIds.has(id)),
    `GESTECH BSBA MORNING roster must start from the pristine seed (expected only ${expectedSeedStudentIds.join(", ")}). Re-seed the disposable database before re-running the e2e suite.`
  );

  // The curated visual baseline screenshots this roster, so its member count
  // must be the seeded one. No journey writes it; the pin keeps a stale
  // database from silently shipping a different baseline.
  const baselineMemberships = await prisma.courseAssignmentMembership.findMany({
    where: {
      course_assignment_id: gestechBsit.id,
      is_active: true,
    },
    select: { student_user_id: true },
  });
  const baselineStudentIds = new Set(
    baselineMemberships.map((membership) => membership.student_user_id)
  );
  const expectedBaselineStudentIds = E2E_CONTRACT.rosterAssignments.gestechBsit.visualMemberIds;
  assertContract(
    baselineStudentIds.size === expectedBaselineStudentIds.length &&
      expectedBaselineStudentIds.every((id) => baselineStudentIds.has(id)),
    `GESTECH BSIT MORNING roster must match the curated visual membership contract. Re-seed the disposable database before re-running the e2e suite.`
  );

  const [courseResponse, bottomUpResponse] = await Promise.all([
    findSubmittedResponse(
      deployments.courseEvaluation.id,
      deployments.courseEvaluation.deployment_name
    ),
    findSubmittedResponse(
      deployments.bottomUpEvaluation.id,
      deployments.bottomUpEvaluation.deployment_name
    ),
  ]);

  await verifyResponseExpectations(courseResponse, bottomUpResponse);
  const poId = await verifyPoEvidenceLink(bsit.id);
  const { gestechAssignment, gestechMobileAssignment } = await verifyStudentLifecycleFixture();
  const { publicationTemplate, publicationTarget } = await verifyPublicationFixture();
  await verifyPoBindingGateFixtures();
  const geCommon = await verifyGeCommonAlignmentFixture();
  const geContract = E2E_CONTRACT.generalEducationReview;
  const geEvaluation = await prisma.courseBoundEvaluation.findUnique({
    where: { id: geContract.evaluationId },
    select: {
      deployment_name: true,
      term_instance_id: true,
      course_assignment: {
        select: { course_id: true, program_id: true, course: { select: { course_scope: true } } },
      },
      cilo_question_bindings: {
        select: {
          section_key: true,
          item_key: true,
          cilo_description_snapshot: true,
          cilo: {
            select: {
              cilo_institutional_outcome_mappings: {
                select: {
                  manifestation: true,
                  institutional_outcome: { select: { id: true, code: true } },
                },
              },
            },
          },
        },
      },
      assignments: {
        where: { response: { is: { status: "SUBMITTED" } } },
        select: {
          response: { select: { id: true } },
          respondent: { select: { id: true, name: true } },
        },
      },
    },
  });
  assertContract(
    geEvaluation?.deployment_name === geContract.title,
    "General Education review fixture must retain its title"
  );
  assertContract(
    geEvaluation.course_assignment.course.course_scope === geContract.courseScope &&
      geEvaluation.assignments.length === geContract.submittedCount,
    "General Education review fixture must retain its scope, title and submitted population"
  );
  const geResponse = geEvaluation.assignments.find(
    (assignment) => assignment.respondent.id === geContract.respondentId
  );
  assertContract(
    geResponse?.response && geResponse.respondent.name === geContract.respondentName,
    "General Education identified review fixture must retain its reviewed respondent"
  );

  const geRatings = await prisma.quantitativeResponseItem.findMany({
    where: {
      response: {
        status: "SUBMITTED",
        deployment_type: "COURSE_BOUND",
        assignment: { course_bound_id: geContract.evaluationId },
      },
    },
    select: { section_key: true, item_key: true, rating_value: true },
  });
  assertContract(
    geRatings.length === geContract.validRatingCount &&
      geRatings.reduce((sum, rating) => sum + rating.rating_value, 0) / geRatings.length ===
        geContract.meanRating,
    "General Education submitted ratings must match the reviewed course mean and item count"
  );
  const geIloEvidence = geContract.iloEvidence.map((expected) => {
    const binding = geEvaluation.cilo_question_bindings.find(
      (entry) => entry.cilo_description_snapshot === expected.ciloDescription
    );
    const mapping = binding?.cilo?.cilo_institutional_outcome_mappings.find(
      (entry) => entry.institutional_outcome.code === expected.code
    );
    assertContract(
      binding && mapping && mapping.manifestation === expected.manifestation,
      `General Education ${expected.code} must retain its reviewed CILO alignment`
    );
    const ratings = geRatings.filter(
      (rating) => rating.section_key === binding.section_key && rating.item_key === binding.item_key
    );
    assertContract(
      ratings.length === expected.ratingCount &&
        ratings.reduce((sum, rating) => sum + rating.rating_value, 0) / ratings.length ===
          expected.meanRating,
      `General Education ${expected.code} must retain its reviewed mean and contribution count`
    );
    return {
      id: mapping.institutional_outcome.id,
      code: expected.code,
      ratingCount: expected.ratingCount,
      meanRating: expected.meanRating,
    };
  });

  const contract = E2E_CONTRACT;
  const fixture: FixtureData = {
    demoPh: { id: contract.demoPh.id, email: contract.demoPh.email },
    beedPh: { id: contract.beedPh.id, email: contract.beedPh.email },
    demoFaculty: { id: contract.demoFaculty.id, email: contract.demoFaculty.email },
    demoSecretary: { id: contract.demoSecretary.id, email: contract.demoSecretary.email },
    demoDean: { id: contract.demoDean.id, email: contract.demoDean.email },
    demoGenEd: {
      id: contract.demoGenEd.id,
      email: contract.demoGenEd.email,
      name: contract.demoGenEd.name,
    },
    academicPeriods,
    gestechBsba: {
      id: gestechBsba.id,
      courseCode: gestechBsba.courseCode,
      programCode: gestechBsba.programCode,
    },
    gestechBsit: {
      id: gestechBsit.id,
      courseCode: gestechBsit.courseCode,
      programCode: gestechBsit.programCode,
    },
    itres1Afternoon: {
      id: itres1Afternoon.id,
      courseCode: itres1Afternoon.courseCode,
      programCode: itres1Afternoon.programCode,
    },
    mm201: { id: mm201.id, courseCode: mm201.courseCode, programCode: mm201.programCode },
    rosterStudents: {
      addable: {
        id: contract.rosterStudents.addable.id,
        name: contract.rosterStudents.addable.name,
        email: contract.rosterStudents.addable.email,
      },
      alreadyActive: {
        id: contract.rosterStudents.alreadyActive.id,
        name: contract.rosterStudents.alreadyActive.name,
        email: contract.rosterStudents.alreadyActive.email,
      },
      csvAdd: {
        id: contract.rosterStudents.csvAdd.id,
        name: contract.rosterStudents.csvAdd.name,
        email: contract.rosterStudents.csvAdd.email,
      },
      suggested: {
        id: contract.rosterStudents.suggested.id,
        name: contract.rosterStudents.suggested.name,
        email: contract.rosterStudents.suggested.email,
      },
      outOfScope: {
        name: contract.rosterStudents.outOfScope.name,
        email: contract.rosterStudents.outOfScope.email,
      },
      axeSuggested: {
        id: contract.rosterStudents.axeSuggested.id,
        name: contract.rosterStudents.axeSuggested.name,
        email: contract.rosterStudents.axeSuggested.email,
      },
    },
    demoStudent: {
      id: contract.demoStudent.id,
      email: contract.demoStudent.email,
      name: contract.demoStudent.name,
    },
    mobileStudent: {
      id: contract.mobileStudent.id,
      email: contract.mobileStudent.email,
      name: contract.mobileStudent.name,
    },
    demoAlumni: { ...contract.demoAlumni },
    demoIndustry: { ...contract.demoIndustry },
    bsit,
    beed,
    courseEvaluation: {
      id: contract.deployments.courseEvaluation.id,
      title: contract.deployments.courseEvaluation.title,
    },
    courseResponse: {
      id: courseResponse.id,
      respondentName: contract.courseResponse.respondentName,
      quantitative: contract.courseResponse.quantitative.map((q) => ({
        prompt: q.prompt,
        rating: q.rating,
      })),
      qualitative: contract.courseResponse.qualitative.map((q) => ({ text: q.text })),
    },
    centralEvaluation: {
      id: contract.deployments.centralEvaluation.id,
      title: contract.deployments.centralEvaluation.title,
    },
    bottomUpEvaluation: {
      id: contract.deployments.bottomUpEvaluation.id,
      title: contract.deployments.bottomUpEvaluation.title,
    },
    bottomUpResponse: {
      id: bottomUpResponse.id,
      respondentName: contract.bottomUpResponse.respondentName,
      poLinks: contract.bottomUpResponse.poLinks.map((p) => ({
        poId,
        poCode: p.poCode,
        ciloLabel: p.ciloLabel,
      })),
    },
    gestechEval: { id: contract.gestechEval.id, title: contract.gestechEval.title },
    gestechAssignment,
    gestechMobileAssignment,
    geCommonAlignment: geCommon,
    generalEducationReview: {
      evaluationId: geContract.evaluationId,
      title: geContract.title,
      responseId: geResponse.response.id,
      respondentName: geContract.respondentName,
      courseId: geEvaluation.course_assignment.course_id,
      programId: geEvaluation.course_assignment.program_id,
      termInstanceId: geEvaluation.term_instance_id,
      iloEvidence: geIloEvidence,
    },
    publicationTemplate,
    publicationTarget,
    publicationDeploymentName: contract.publicationDeploymentName,
    publicationStudents: contract.publicationStudents.map((student) => ({ ...student })),
    programWidePartialMapping: { ...contract.programWidePartialMapping },
    programWideUnboundBaseline: { ...contract.programWideUnboundBaseline },
  };

  mkdirSync(join(__dirname, ".."), { recursive: true });
  writeFileSync(FIXTURE_DATA_PATH, JSON.stringify(fixture, null, 2));
  await prisma.$disconnect();
  console.log("Fixture data discovered:", FIXTURE_DATA_PATH);
}
