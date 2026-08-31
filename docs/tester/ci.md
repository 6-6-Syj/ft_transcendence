
# Continuous Integration (CI) and YAML Syntax

The purpose of this document is to explain the fundamental concepts of Continuous Integration (CI) and to decode the syntax of the `.yml` (YAML) configuration files used to automate our test and deployment pipelines.

---

## 1. What is Continuous Integration (CI)?

**Continuous Integration** is a software development practice that consists of automating the verification of every change made to the source code.

### Why use it?
* **Reliability:** Detect regressions and syntax, typing, or logic errors immediately after a change.
* **Confidence:** Guarantee that the main branch (`main` or `dev`) always stays stable and functional.
* **QA role:** For a QA tester, CI is the ultimate tool. It runs test suites transparently and systematically without any manual intervention.

---

## 2. How the CI cycle works

A CI pipeline runs according to a precise sequence of events:

```
[ Event: Push / PR ] ──> [ Workflow Trigger ] ──> [ Runner Provisioning ]
│
[ Validation Report ] <── [ Steps / Commands Execution ] <────┘
```

1. **The trigger:** A developer pushes or opens a Pull Request.
2. **The orchestrator (e.g. GitHub Actions):** Intercepts the event, reads the matching `.yml` configuration file, and prepares the environment.
3. **The execution server (Runner):** An isolated virtual machine (often running Ubuntu Linux) is started.
4. **The job execution:** The runner fetches the code, installs the tools (Node.js, Docker, Rust, etc.), installs the dependencies, then runs the validation scripts.
5. **The verdict:** If every step succeeds, the CI turns green. If a single command fails, the CI turns red and blocks the code from being merged.

---

## 3. Understanding the Structure and Syntax of a `.yml` File

The **YAML** format is a human-readable data serialization format. It is widely used to configure DevOps tools (Docker Compose, GitHub Actions...).

### The Golden Rules of YAML
1. **Strict indentation:** YAML does not use braces `{}` or semicolons `;`. Everything relies on spaces. Bad indentation breaks the file. Tabs are forbidden; **2 spaces** per level is the common convention.
2. **Key-value pairs:** Data is represented as `key: value`. Mind the mandatory space after the colon `: `.
3. **Lists:** List items start with a dash `-` followed by a space.

### Fundamental Syntax Example

```yaml

my_key: a_text_value          # A string
a_number: 42                  # An integer
a_boolean: true               # A boolean (true/false)

# A nested object
configuration:
  port: 5173
  environment: development

# A list of items
allowed_branches:
  - main
  - dev
  - dev-front
```
