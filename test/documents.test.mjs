// Every GraphQL document the exporter sends is a query that validates
// against the documented Sophos Fusion schema it belongs to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSchema, parse, validate, visit, OperationTypeNode } from "graphql";
import { DOCUMENTS } from "../dist/sophos/documents.js";

const schemaFor = {
  ExportCasesPage: "cases-v2",
  ExportCaseReferenceData: "cases-v2",
  ExportDetectionSearch: "detections-v2",
  ExportDetectionCount: "detections-v2",
  ExportAiDefenseOverview: "ai-defense-activity-v1",
  ExportAiActivities: "ai-defense-activity-v1",
  ExportAiAppInventory: "ai-defense-activity-v1",
  ExportAiUserInventory: "ai-defense-activity-v1",
  ExportAiAppSanctioning: "ai-defense-policy-v1",
  ExportAiPolicies: "ai-defense-policy-v1",
  ExportIdentityProviders: "identity-v1",
  ExportIdentityPostures: "identity-posture-v1",
  ExportIdentities: "identity-v1",
  ExportIdentityFindings: "identity-findings-v1",
  ExportIdentityChecks: "identity-findings-v1",
  ExportIdentityRisk: "identity-findings-v1",
  ExportIdentityBreaches: "identity-compromise-v1",
};

const schemas = new Map();
function schema(name) {
  if (!schemas.has(name)) {
    const sdl = readFileSync(new URL(`../schemas/fusion/${name}.graphql`, import.meta.url), "utf8");
    schemas.set(name, buildSchema(sdl, { assumeValidSDL: true }));
  }
  return schemas.get(name);
}

test("every document has a schema to check against", () => {
  assert.deepEqual([...DOCUMENTS.keys()].sort(), Object.keys(schemaFor).sort());
});

for (const [name, document] of DOCUMENTS) {
  test(`${name} is one named query that validates against ${schemaFor[name]}`, () => {
    const ast = parse(document);
    assert.equal(ast.definitions.length, 1);
    const [op] = ast.definitions;
    assert.equal(op.kind, "OperationDefinition");
    assert.equal(op.operation, OperationTypeNode.QUERY);
    assert.equal(op.name?.value, name);
    const errors = validate(schema(schemaFor[name]), ast);
    assert.deepEqual(errors.map((e) => e.message), []);
  });
}

test("no document asks for any part of a leaked password", () => {
  // Breach.maskedPassword; Finding.result, which holds a credential leak's masked_password; and the
  // finding history, whose first entry repeats the result in its diff.
  const forbidden = new Set(["maskedPassword", "result", "findingHistory", "diff"]);
  for (const [name, document] of DOCUMENTS) {
    visit(parse(document), {
      Field(node) {
        assert.ok(!forbidden.has(node.name.value), `${name} selects ${node.name.value}`);
      },
    });
  }
  assert.ok(DOCUMENTS.has("ExportIdentityBreaches") && DOCUMENTS.has("ExportIdentityFindings"));
});
