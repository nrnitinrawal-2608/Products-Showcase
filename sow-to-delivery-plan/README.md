# SOW to delivery plan agent

[See the example page](https://nrnitinrawal-2608.github.io/Products-Showcase/sow-to-delivery-plan/) · [Product walkthrough (PDF)](../assets/SOW-Agent-Walkthrough.pdf) · [All projects](../)

An AI agent built in n8n that turns a Statement of Work (SOW) into a structured delivery plan, then revises that plan when you ask for changes.

Built as a hands-on project to practise AI agent design from a delivery management point of view. All data in this repo is fictitious.

## What it produces

Paste a SOW into the chat and the agent returns:

1. Scope summary, including anything unclear
2. Assumptions
3. Milestone plan (week, phase, key activities, deliverables, gate criteria)
4. Resource plan (roles and rough effort per phase)
5. RAID log (top 5 risks with impact, likelihood and mitigation, plus key dependencies)
6. Open questions to ask the client before kickoff
7. A self-check line that verifies the numbers (see Self-check below)

If the SOW is missing information, the agent states an assumption instead of inventing facts.

## How it works

```
Chat trigger -> AI Agent -> Google Gemini chat model
                         -> Simple Memory (keeps the conversation)
                         -> Calculator tool (self-check)
```

- **Chat trigger:** receives the pasted SOW.
- **AI Agent:** a system prompt sets the role (senior delivery manager at a cybersecurity professional services firm) and the six-part output format.
- **Gemini chat model:** generates the plan. Retry on fail is enabled because free-tier models can be busy.
- **Calculator tool:** the agent uses it to check that the pilot and wave user counts add up to the SOW total, and that the phases fit the stated number of weeks.
- **Simple Memory:** lets you follow up, for example "Move the pilot to Week 5 and add a 2-week buffer before Wave 3", and get a revised plan instead of a fresh one.

## Demo

**Fictitious SOW used for testing:**

> Migrate 5,000 users from an on-prem web proxy to a cloud SWG over 12 weeks. Customer provides IdP access and network team support. Includes policy migration, pilot with 100 users, 3 rollout waves, and 2 weeks of hypercare. Out of scope: endpoint hardware changes.

**Result: full delivery plan**

![Full plan output](screenshots/01-first-plan.png)

**Follow-up used to test memory:**

> Move the pilot to Week 5 and add a 2-week buffer before Wave 3. Update the milestone plan.

**Result: revised plan**

The agent returned an updated milestone plan with the pilot in Week 5, a 2-week stabilisation buffer, and Wave 3 in Week 10, still within the 12-week schedule.

![Revised plan after follow-up](screenshots/02-memory-update.png)

## Self-check

The agent verifies its own numbers before answering. It ends every answer with one line starting with "Check:". If the numbers do not add up, it flags the gap instead of fixing it silently.

**Fictitious SOW used for the self-check test:**

> Cloud SWG migration for a fictitious client, Acme Bank. Migrate 5,000 users from an on-prem proxy to a cloud Secure Web Gateway in 12 weeks. Pilot: 100 users. Wave 1: 1,200 users. Wave 2: 1,800 users. Wave 3: 1,500 users. 2 weeks of hypercare support after the final wave. Client provides a technical contact and change approval within 5 business days.

**Result (16 December 2026):** the agent used the Calculator tool twice, found that the groups total 4,600 users against 5,000, and flagged the 400-user gap in the scope summary, the risks, the open questions and the final Check line.

![The agent after the run, with green ticks on every part](screenshots/05-agent-finished.png)

![Original result, part 1](screenshots/07-december-plan-part-1.png)

![Original result, part 2](screenshots/08-december-plan-part-2.png)

**What I would question:** it planned 14 weeks, but the SOW says 12. It put the 2 weeks of hypercare after week 12, and it didn't ask the customer if that is right. In [my November test](screenshots/03-self-check.png), with the same SOW and a different Gemini model, it fitted everything into 12 weeks. This is why a person must check every plan.

More pictures: [while it is running](screenshots/04-agent-running.png) · [the run log](screenshots/06-run-log.png)

## Run it yourself

1. Install Node.js (n8n needs version 20.19 to 24.x).
2. Start n8n:
   ```
   npx n8n
   ```
3. Open `http://localhost:5678` and create a local owner account.
4. Create a free Gemini API key at [Google AI Studio](https://aistudio.google.com).
5. In n8n, import `SOW_to_Delivery_Plan_Agent.json` (open a new workflow, click the three dots at the top right, then Import from File).
6. Open the Google Gemini Chat Model node, create a new credential, and paste your own API key.
7. Choose an available Gemini Flash model, save, and chat.

## Notes

- No API keys or credentials are stored in this repo.
- The workflow file was last tested on 16 December 2026, with n8n 1.123 and Gemini 3.5 Flash-Lite. Screenshots 04 to 08 are from that run. Screenshots 01 to 03 are from November 2026, with a newer n8n and Gemini 3.7 Flash.
- Model availability and free-tier capacity change often. If a model is busy or closed to new users, pick another Flash or Flash-Lite model in the Gemini node.
- Use fictitious or non-confidential SOWs only.

## Limits

- Only a few tests so far, so a person must check every plan.
- It can write a different plan each time, even from the same SOW.
- You paste text. It can't read a PDF.
- The number check is an instruction to the AI, not a fixed rule, so it could be missed.

## Possible next steps

- Add up the numbers with a fixed rule, outside the AI

- Output the plan to a Google Sheet or a project tool
- Add evaluation test cases with several sample SOWs

Built by Nitin Rawal.
