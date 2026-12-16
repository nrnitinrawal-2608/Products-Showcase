# Project early warning radar

Many projects look green on the board until it is too late. The early signs are often in other places: an old support case, a customer who stopped replying, hours going faster than the work.

This tool puts those signs in one place and shows which project to look at first.

**It is a prototype. All customers, people and numbers in it are made up.** It has not been used on live projects.

![The radar](screenshots/1-radar.png)

## How it is different from a project board

It doesn't replace Jira. Jira is good for tasks, sprints and capacity. This adds the signs that usually sit outside it, in email, the CRM, the support tool and the project manager's head.

Open **Mid-project example** to see one made-up project from week 1 to week 12, with the board status next to the radar.

![One project, week by week](screenshots/2-mid-project-example.png)

I wrote that example to show the idea. It doesn't prove the tool works.

## The signs

These are the starting numbers for a **normal priority** project. High priority projects warn earlier, and low priority ones later.

| Sign | Amber | Red | Comes from |
|---|---|---|---|
| Contract term: days left | 60 | 30 | Project list |
| Hours used (OK if the work is as far along as the hours) | 70% | 90% | Project list |
| Change orders and free work, last 90 days | 1 | 2 | CRM |
| Oldest open support case | 30 days | 45 days, or escalated | Support tool |
| Customer is waiting for our reply | 2 working days | 5 working days | Email |
| No contact, from us or the customer | 5 working days | 10 working days | Email |
| Follow-ups we sent, last 14 days | 2 | 3 | Email |
| Customer is questioning the project | | Yes | Email |
| Customer success rating | Warm | Hot | Customer success |
| Project manager's answers to 10 questions | Any yes | Yes to either of the first two | Project manager |
| Gaps in the sales handover | 3 | | Handover checklist |

One red means **Act now**. Two ambers mean **Caution**. One amber means **Watch**. A sign with no data shows as "No data", never as OK.

## Can the rules be changed?

Yes. The **Rules** page has buttons for stricter and softer, and every number can be edited. The numbers are my starting guesses.

- Each project has a priority: High, Normal or Low. Each priority has its own rules.
- A project in trouble moves to the High rules by itself. Two quiet days can be fine on a low priority project, but not on a hot one.
- A low priority project can stay quiet until its next planned call, for up to 20 working days.
- If there is a good reason for a red, write it down. The sign turns green for two weeks, and then it counts again.

![The rules page](screenshots/3-rules.png)

## What you can do with it

- Add a project at any point. You only need today's numbers.
- See all projects in one table, with the status, the reason, the next step, the owner, the target date and remarks.
- Hover over any coloured box, or tap it on a phone, to see why it is red or amber.
- Switch between this week, all 11 signs, and week by week.
- Switch between light and dark with the button at the top right. Light is the default.
- Load CSV files for projects, change orders, support cases, email and customer success.
- Copy a summary into Word or email, with headings and bullets.
- Get a draft message to edit. The tool never sends anything.
- Record how each warning ended, so you can see the share of false alarms.

## Your data

Nothing is saved, except your choice of light or dark. Every time the page is opened, it starts fresh with the sample projects. If you load your own data, it stays in your browser tab, and you can download a backup to keep it. There is no server and no login, and nothing is sent anywhere. Please don't load real customer data unless your company allows it.

## What it doesn't do yet

- It doesn't connect to Jira, a CRM or email. You load files.
- It uses fixed rules, not AI.
- The rules have not been tested on real projects.
- Working days are Monday to Friday. Public holidays are not taken out.

Next, I would run it on finished projects. Would it have caught the ones that went wrong, and how many false alarms would it have given?

## How it was built

I designed the signs and rules as a spreadsheet first. Then I built this version with the help of Claude, an AI tool.

It is plain HTML, CSS and JavaScript, with nothing to install. Open `index.html` to run it. To run the tests: `node tests/test.js`

Nitin Rawal
