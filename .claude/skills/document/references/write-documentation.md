# How to write documentation

- [Key points](#key-points)
- [When to write documentation](#when-to-write-documentation)
- [Where to write docs](#where-to-write-docs)
- [Mistakes to avoid](#mistakes-to-avoid)

## Key points

- [ ] As close to the relevant code as possible (see [Where to write docs](#where-to-write-docs))
  - **Why**: found when you work on the code, and updated when you change it
- [ ] Concise
  - **Why**: easier to understand the main point, makes sure it is read, easier to maintain
- [ ] Pretty / engaging
  - **Why**: easier to remember, makes you want to read it more often
  - **How**: use markdown tables or mermaid schemas
- [ ] Table of contents in long docs
  - **Why**: gives an overview and helps find the right section quickly
  - **How**: VS Code extension "Markdown All in One" (yzhang.markdown-all-in-one), command "Create Table of Contents"
- [ ] Good and bad examples from the code
  - **Why**: makes it easier to understand and apply
- [ ] A `Key points` section with the why of each point, for standards
  - **Why**: makes them easy to apply, and to check the task was done properly
- [ ] A "Mistakes to avoid" section for a task standard
  - **Why**: so the same mistakes are not made again

## When to write documentation

- you struggled to remember how to do something, like how to test the purchase flow in preview
- you got a PR comment asking you why you wrote that code
- you wrote a hack / workaround for a complex problem

## Where to write docs

Follow the "colocation" principle also used for code: the documentation lives as close as possible to the code it documents. Link it from the files where it could be needed.

1. Why a line of code exists, when not explicit: a comment right above it
2. Function documentation: JSDoc
3. Feature documentation: next to the feature (e.g. a `README.md` in its folder)
4. General dev documentation: `/docs`

## Mistakes to avoid

- Re-write documentation of libraries
    - **Why**: it gets out of date when the lib is updated, and the team forgets to update it
    - **Solution**: link the documentation of the lib, focus on what is specific to our app
- Explain what the code does
    - **Why**: the code should be self explanatory, and explanations get out of date
    - **Solution**: clear variable names, extract the functions or variables that are not clearly named
- Rely too heavily on AI to generate the doc
    - **Why**: by default AI generates verbose doc
    - **Solution**: prompt it with this standard as example and take time to clean the result
