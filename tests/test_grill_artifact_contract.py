"""Static regression checks for the Grill-to-Build v1.3 domain-document contract.

Run: python3 -m unittest discover -s tests -p 'test_grill_artifact_contract.py'
"""

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


class GlossaryContractTests(unittest.TestCase):
    def test_canonical_writers_are_separated(self):
        skill = read("grill-to-build/SKILL.md")
        contracts = read("grill-to-build/references/artifact-contracts.md")
        for text in (skill, contracts):
            self.assertIn("`GLOSSARY.md`", text)
            self.assertIn("`PROJECT.md`", text)
        self.assertIn("terms", skill.lower())
        self.assertIn("living", contracts.lower())
        self.assertIn("migration-from-context.md", skill)

    def test_migration_covers_both_legacy_shapes(self):
        guide = read("grill-to-build/references/migration-from-context.md")
        for item in (
            "CONTEXT.md", "CONTEXT-MAP.md", "Context.md",
            "GLOSSARY.md", "GLOSSARY-MAP.md", "PROJECT.md",
            "git mv", "Do not overwrite",
        ):
            self.assertIn(item.lower(), guide.lower())

    def test_consumer_uses_new_names(self):
        prompt = read("task-execution-prompt/SKILL.md")
        checklist = read("task-execution-prompt/references/authoring-checklist.md")
        for text in (prompt, checklist):
            self.assertIn("`GLOSSARY.md`", text)
            self.assertIn("`GLOSSARY-MAP.md`", text)
            self.assertIn("`PROJECT.md`", text)

    def test_related_skills_do_not_diverge(self):
        quick = read("quick-build/SKILL.md")
        execute = read("execute-task/SKILL.md")
        execution = read("execute-task/references/portable-workflow.md")
        for content in (quick, execute, execution):
            self.assertIn("`GLOSSARY.md`", content)
        self.assertIn("`GLOSSARY-MAP.md`", quick)
        self.assertIn("`PROJECT.md`", quick)
        self.assertIn("does not require or create a glossary", quick)
        self.assertIn("Do not automatically", execute)

    def test_no_persistent_diagram_can_use_native_chat_visualization(self):
        presentation = read("grill-to-build/references/presentation-and-interaction.md")
        preferences = read("grill-to-build/references/preferences-and-diagrams.md")
        readme = read("grill-to-build/README.md")
        for body in (presentation, preferences, readme):
            self.assertIn("no persistent diagram", body.lower())
            self.assertIn("in-chat", body.lower())
        self.assertIn("no diagrams anywhere", preferences.lower())

    def test_prerequisite_scout_names_human_actions_per_ticket(self):
        skill = read("grill-to-build/SKILL.md")
        scout = read("grill-to-build/references/prerequisite-scout.md")
        contracts = read("grill-to-build/references/artifact-contracts.md")
        build = read("grill-to-build/references/specification-tickets-and-build.md")
        self.assertIn("prerequisite-scout.md", skill)
        self.assertIn("prerequisite-scout.md", build)
        self.assertLess(skill.index("### 5. Decompose tickets"), skill.index("### 6. Scout prerequisites"))
        self.assertLess(skill.index("### 6. Scout prerequisites"), skill.index("### 7. Build"))
        for body in (skill, scout, contracts):
            self.assertIn("`PREREQUISITES.md`", body)
            self.assertIn("## Human actions", body)
        for item in ("read-only", "ready", "missing", "unclear", "Before work starts", "At the end", "Before starting a ticket"):
            with self.subTest(item=item):
                self.assertIn(item.lower(), scout.lower())

    def test_scout_leaves_decided_steps_off_the_human_actions(self):
        skill = read("grill-to-build/SKILL.md")
        scout = read("grill-to-build/references/prerequisite-scout.md")
        contracts = read("grill-to-build/references/artifact-contracts.md")
        readme = read("grill-to-build/README.md")
        section = "Covered by decisions already made"
        for name, body in (("SKILL.md", skill), ("scout", scout), ("contracts", contracts), ("README", readme)):
            with self.subTest(file=name):
                self.assertIn(section, body)
        step4 = scout[scout.index("## 4. Find the human actions"):scout.index("## 5. Write the ledger")]
        step5 = scout[scout.index("## 5. Write the ledger"):scout.index("## 6. Hand off the pack")]
        step6 = scout[scout.index("## 6. Hand off the pack"):scout.index("## 7. Keep it current")]
        for item in (
            "A decision the user already made covers it",
            "deploys, merges, releases and credential placement",
            "reports it afterwards",
            "never goes back to the user as an approval",
            "covered step",
            "apart from the human actions",
            "approving a design or a release that no recorded decision covers",
            "identity, money, legal acceptance or hands",
        ):
            with self.subTest(step=4, item=item):
                self.assertIn(item, step4)
        self.assertIn(f"## {section}", step5)
        self.assertIn(section, step6)

    def test_scout_settles_lookups_before_asking(self):
        scout = read("grill-to-build/references/prerequisite-scout.md")
        step4 = scout[scout.index("## 4. Find the human actions"):scout.index("## 5. Write the ledger")]
        self.assertIn("A fact that a lookup can settle", step4)
        self.assertIn("before anything is put to the user", step4)
        self.assertIn("State each uncertainty that remains once", step4)

    def test_questions_are_numbered_by_hand_and_cited(self):
        skill = read("grill-to-build/SKILL.md")
        grilling = read("grill-to-build/references/grilling-and-modeling.md")
        presentation = read("grill-to-build/references/presentation-and-interaction.md")
        contracts = read("grill-to-build/references/artifact-contracts.md")
        readme = read("grill-to-build/README.md")
        for name, body in (("SKILL.md", skill), ("presentation", presentation), ("README", readme)):
            with self.subTest(file=name):
                self.assertIn("Question 6", body)
        section = grilling[grilling.index("## Numbering questions"):grilling.index("## Selecting questions")]
        for item in (
            "running total",
            "Write the number into the question's own text",
            "Never renumber and never reuse",
            "numbered list",
            "A comment box is not a question",
            "Cite the number in the answer",
            "Never restart at 1",
        ):
            with self.subTest(item=item):
                self.assertIn(item, section)
        self.assertIn("Q1 to Q4", contracts)
        self.assertIn("**Questions:**", contracts)
        self.assertIn("Number every question by hand", skill)

    def test_every_question_can_be_answered_outside_its_options(self):
        skill = read("grill-to-build/SKILL.md")
        presentation = read("grill-to-build/references/presentation-and-interaction.md")
        readme = read("grill-to-build/README.md")
        for name, body in (("SKILL.md", skill), ("presentation", presentation), ("README", readme)):
            with self.subTest(file=name):
                self.assertIn("comment", body.lower())
                self.assertRegex(body, r"approve[- ]or[- ]reject|approve or needs changes")
        for item in (
            "comment field on every question",
            "Read the comment before acting on a selection",
            "the comment states the decision",
            "Do not force information into verdicts",
            "A comment alone is a valid answer",
        ):
            with self.subTest(item=item):
                self.assertIn(item, presentation)

    def test_no_active_context_as_glossary_claims(self):
        files = (
            "grill-to-build/SKILL.md",
            "grill-to-build/references/grilling-and-modeling.md",
            "grill-to-build/references/specification-tickets-and-build.md",
            "grill-to-build/references/presentation-and-interaction.md",
            "grill-to-build/README.md",
        )
        forbidden = (
            "Context defines terminology",
            "Context as shared terminology",
            "canonical Context sections",
            "default Markdown/Mermaid in `Context.md`",
        )
        for path in files:
            body = read(path)
            for bad in forbidden:
                with self.subTest(file=path, stale=bad):
                    self.assertNotIn(bad, body)


if __name__ == "__main__":
    unittest.main()
