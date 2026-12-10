# Scalency OS database

**Status: live in Supabase (3 November 2026).** Migration `20261103120000_application_journey` was run in the SQL editor and recorded in `supabase_migrations.schema_migrations`, so the Supabase CLI treats it as applied. The tables are empty.

The plain-English guide to the database. The exact instructions Supabase follows are in `supabase/migrations/`. This first version covers the application journey (L1–L3 in `docs/plans/automation-engine.md`) and the basics the automation engine needs.

## The idea

The database is a filing cabinet with **one locked drawer per business**: Scalency, and later each client. Replacing GHL sub-accounts, everything sits inside a drawer, and a team member can only open the drawers they've been given a key to.

## The tables

A table is like one spreadsheet tab: rows are records, columns are details.

### Drawers and keys

| Table | What it holds |
|---|---|
| `accounts` | One row per business. Time zone, SMS sending window (8 am–8 pm by default) and **test mode**. |
| `account_members` | Who on the team can open which drawer, and their role (owner, admin, member). |

### People and labels

| Table | What it holds |
|---|---|
| `contacts` | Name, email, phone (with country code), consent to email and SMS, unsubscribes, where they came from, and a test-contact flag. One contact per email per account, so nobody is duplicated. |
| `tags` and `contact_tags` | Labels, e.g. "unqualified" or "booked call", and which contacts carry them. |
| `custom_fields` | The extra questions each business asks, e.g. monthly revenue. Each client can have different ones. |
| `custom_values` | Dates, links, names and addresses used in messages, so nothing is typed into a message (Automation Standards SOP). |

### Pipelines

| Table | What it holds |
|---|---|
| `pipelines` and `pipeline_stages` | e.g. the lead-gen pipeline and its stages, in order. |
| `opportunities` | A contact's place in a pipeline: stage, open / won / lost, value, the closer assigned, and their **qualifying answers** (Custom Fields SOP: answers go on the opportunity). |

### Applications

| Table | What it holds |
|---|---|
| `forms` | Each application form: step 1 fields, qualifying questions, the rules that disqualify, and where qualified and unqualified people are sent. Stored as settings, so each client's form can differ. |
| `form_submissions` | One row per application. Created **the moment step 1 arrives** ("started"), then updated to "qualified" or "unqualified" when the rest is answered. Also records which answer disqualified them and where they came from (page, ad, UTM tags). |

### Automations

| Table | What it holds |
|---|---|
| `workflows` | Each automation: its name, what starts it (the trigger), its named steps, and whether it's draft, active or paused. |
| `workflow_enrollments` | Each time a contact goes through a workflow: which step they're on, when the next step is due, and why they left. This is GHL's "enrolment history". |
| `workflow_step_runs` | Every step the engine ran, skipped or failed: the execution log. |
| `message_templates` | Email and SMS templates (Automation Standards SOP: templates first). |
| `messages` | Every email and SMS sent or received, with its delivery status and any error. This later feeds the SMS Failure workflow, the "reply YES" check and a shared inbox. |
| `activity` | A timeline per contact: everything that happened to them, in order. |

## How an application flows through the cabinet

1. **Step 1 arrives** (name, email, phone): the server finds or creates the **contact**, creates a **form submission** marked "started" and an **opportunity** in the first stage, and logs it in **activity**. The Application Started workflow starts (a new **enrollment**).
2. **The rest arrives:** the answers are saved on the submission and the opportunity. The form's rules mark it **qualified** or **unqualified** (recording the answer that disqualified them), and the opportunity moves stage.
3. **The engine** sees the change, ends the Application Started follow-ups, and starts the Qualified or Unqualified workflow. Every step it runs goes into the **execution log**, and every message into **messages**.

## Safety built into the cabinet

These are rules the database itself enforces, so a mistake in the app can't break them:

- **Locked drawers (row-level security):** a signed-in team member only sees accounts they're a member of. Public visitors (people filling in forms) can't read or write anything directly. Their answers go through the app's server.
- **No cross-wiring:** a contact, tag, pipeline or workflow in one account can't be linked to a record in another account.
- **Stages match pipelines:** an opportunity can't sit in a stage from a different pipeline.
- **Client approval:** a workflow can't be switched to active until it's marked as client-approved (Automation Standards SOP: nothing goes to a client's customers without their approval).
- **Test mode on by default:** new accounts start in test mode, where messages go only to the test email and phone.
- **One at a time:** a contact can't be in the same workflow twice at once.
- **Clean data:** phone numbers must include the country code, emails must look like emails, and every contact needs an email or a phone.

## Setting up an account

Migration `20261109120000_account_setup` adds two helpers that are run by hand in the Supabase SQL editor. The app and the public can't call them.

| Helper | What it does |
|---|---|
| `setup_account(name, slug, owner_email, test_phone)` | Creates the account (in test mode, with the owner's email as the test inbox), makes that login its **owner**, and adds the **Lead gen** pipeline with its 10 stages. |
| `add_account_member(slug, email, role)` | Gives another login access to an account, as owner, admin or member. |

The login must exist first: invite the person in Supabase under Authentication > Users. Step-by-step instructions are in `docs/setup-dev.md`.

## Sign-up and onboarding

Migration `20261110120000_self_signup` lets anyone create an account from os.scalency.us/signup and set up their own workspace.

| Part | What it does |
|---|---|
| `profiles` table | One row per login: full name, role and mobile number. People can only see and edit their own row. |
| `accounts.onboarding` | What the business told us when it signed up: website, industry, team size, goals, leads each month and how they heard about us. |
| `create_my_workspace(business_name, details)` | Called by the app at the end of onboarding, as the signed-in person. Creates their account in test mode (their email is the test inbox), makes them the **owner** and adds the **Lead gen** pipeline with its 10 stages. If they already own an account it returns that one. Signed-out visitors can't call it. |

The flow: **/signup** (name, email, password), then **/welcome** (about you, your business, your goals), then the dashboard.

## Launch

Migration `20261111090000_launch` gets the app ready for public use.

| Part | What it does |
|---|---|
| `create_my_workspace` (updated) | New workspaces start empty. The owner builds their own pipeline in the app, from a template or their own stages. |
| `tasks` table | To-dos with an optional due date and contact. Members of the workspace can see and change them. |
| `account_invites` table | An owner or admin adds an email. `accept_my_invites()` joins that person to the workspace when they sign up or log in. |
| `profiles.email` and `is_teammate()` | Teammates can see each other's names and emails on the Team page. |
| `remove_account_member()` | Owners can remove someone from their workspace (not themselves). |

## Workspaces, workflows and chat

Migration `20261112090000_workspaces_workflows_chat`.

| Part | What it does |
|---|---|
| `create_workspace(name)` | Creates another workspace (like a GoHighLevel sub-account) with the signed-in person as owner. Up to 25 each. The app remembers the current one in a cookie. |
| `my_pending_invites()`, `accept_invite(id)` | Lets someone who already has a login see and accept invites from the workspace menu. |
| `chat_channels`, `chat_messages` | Team chat. Members read and post in their workspace; messages from workflows have no author. Realtime is switched on for live updates. |
| `enroll_contact()` | Puts a contact into a workflow (once at a time). |
| `run_due_workflows(account)` | The engine. Runs due steps for each enrolment, stops at each wait, logs every step in `workflow_step_runs`. Supabase Cron calls it every minute; the app also calls it straight after a change so the first steps run at once. |
| Triggers on `contacts` and `opportunities` | A new contact, or a contact entering a stage, enrols them in matching active workflows. |

**Workflow format.** `trigger` is `{"type": "contact_created"}`, `{"type": "stage_entered", "stage_id": "..."}` or `{"type": "manual"}`. `steps` is a list run top to bottom:
`wait` (amount, unit: minutes/hours/days), `email` (subject, body), `sms` (body), `task` (title, due_in_days), `move_stage` (stage_id), `note` (text), `notify_team` (text, posted in #leads). Messages can use `{{first_name}}`, `{{last_name}}`, `{{name}}`, `{{email}}`, `{{phone}}` and `{{workspace}}`.

**Test mode.** Emails and texts are saved in `messages` addressed to the workspace's test email or phone, with status `held_test_mode`. Nothing is delivered until Resend and Twilio are connected.

## Workflow pack

Migration `20261113090000_workflow_pack`.

| Part | What it does |
|---|---|
| `contacts.owner_id` | Who looks after the contact. Set on the contact page or by an "Assign" step. |
| `workflows.stop_on_reply` | On by default. A reply from the lead takes them out of the workflow, unless it is in a "Wait for a reply" step. |
| `outbound_webhooks` | Webhooks queued by workflows. The app's clock posts them (secret key only) and records the answer. |
| `sms_window_opens()`, `next_local_time()` | Texting hours and "wait until 9am" in the workspace's time zone (`accounts.timezone`, `sms_window_start`, `sms_window_end`). Texting hours apply in live mode only. |
| `wf_condition()` | Checks an if/else condition. |
| Triggers on `contact_tags`, `opportunities.status`, `messages` | Tag added or removed, deal won or lost, and lead replied start matching workflows. A reply also wakes "Wait for a reply" steps. |

**New triggers.** `{"type": "tag_added", "tag": "Hot"}`, `tag_removed`, `{"type": "deal_won"}`, `deal_lost`, `{"type": "message_received", "channel": "any|sms|email"}`, `{"type": "webhook", "token": "..."}` (leads posted to `/api/hooks/<token>`).

**New steps.** Every step now has an `id`. `wait_until` (hour, minute, weekdays_only), `wait_for_reply` (amount, unit), `if_else` (condition: field, value, negate; else: a later step id or "end"), `add_tag`/`remove_tag` (tag), `assign` (user_id or "round_robin"), `set_status` (open/won/lost), `add_to_workflow`/`remove_from_workflow` (workflow_id), `webhook` (url, https only), `end`. Conditions: `replied`, `has_tag`, `in_stage`, `deal_status`, `has_email`, `has_phone`, `has_owner`, `source_is`. `{{source}}` is a new merge field.

**Safety.** Unsubscribed contacts are never emailed or texted (STOP replies set `sms_unsubscribed_at`). If/else can only jump forward, so a workflow can never loop.

**Text replies.** Twilio posts replies to `/api/inbound/twilio` (signature checked). The reply is matched to whoever was last texted at that number, saved in `messages` as inbound, and shown in the Inbox.

## Email designer and custom fields

Migration `20261114090000_email_builder_fields`.

| Part | What it does |
|---|---|
| `messages.html` | The designed version of an email (from the Design or HTML code tab). A full HTML document is sent as written; a design is placed in the clean Scalency frame. |
| `render_template()` | Now also fills `{{contact.<key>}}` (custom fields on the contact), `{{custom_values.<key>}}`, `{{owner_name}}`, `{{owner_first_name}}`, `{{owner_email}}`, `{{owner_phone}}`. Unknown keys become blank. |
| `preview_template()` | Fills merge fields for one contact, for previews in the app. |
| New steps | `update_field` (field: first_name, last_name, source or custom:<key>; value) and `email_team` (to: owner, everyone or a user id; subject; body). Team emails go to staff, so test mode doesn't redirect them. |

Custom fields (`custom_fields`, object "contact") and custom values (`custom_values`) are managed in Settings, then Custom fields.

### Field types

Migration `20261118090000_field_types`. Each custom field has a type: short text, long text, number, money, date, dropdown (`select`), multi-select, yes/no, website link, email or phone. Dropdowns keep their choices in `options` (up to 50).

Values live in `contacts.custom` in their proper shape: numbers and money as numbers, yes/no as true/false, multi-select as a list, dates as `YYYY-MM-DD`. The trigger `contacts_shape_custom` (function `shape_contact_custom`) shapes every write, including workflow "Update a field" steps, using `coerce_field_value`. Anything it can't read is kept as text, so nothing is lost. `render_template` shows these nicely in messages: lists as "a, b", Yes/No, dates as "1 Dec 2026", money with two decimals.

The AI setup assistant can now create typed fields and dropdown options.

## AI setup assistant

Migration `20261117090000_ai_setup`, plus the edge function `supabase/functions/ai-setup`.

| Part | What it does |
|---|---|
| `workspace_setups` | One row each time someone asks the AI to suggest a setup. Holds a short excerpt of what they shared, the AI's proposal (`blueprint`), the status (draft, applied, undone) and what was built (`result`). Members can read their account's rows; owners and admins create drafts. |
| `can_manage_account()` | True for the account's owner or an admin. |
| `apply_workspace_setup(setup, plan)` | Builds a reviewed plan in one go: creates the pipeline if there isn't one (or replaces its stages when asked and no deals exist), adds new fields, tags and custom values only, creates workflows switched off, adds tasks for the person running it. A setup can only be applied once. |
| `undo_workspace_setup(setup)` | Removes what a setup added, keeping anything already in use (workflows that are on or have run, tags on contacts, pipelines with deals, finished tasks). |
| Edge function `ai-setup` | Reads pasted text, a voice transcript or a PDF and asks Claude for a proposal. Claude can only pick from fixed building blocks; workflows come from our tested templates by key, never written by the AI. Limited to 20 runs per workspace per day. Needs the `ANTHROPIC_API_KEY` secret (and optionally `ANTHROPIC_MODEL`). |

Nothing changes in a workspace until someone reviews the proposal and clicks Build.

## Workspace names in sign-in emails

Migration `20261118120000_workspace_name_in_emails`. Each user's auth metadata holds `workspace_name`: the first workspace they joined. `sync_workspace_name(user)` sets it, and triggers keep it current when someone joins or leaves a workspace (`account_members_workspace_name`) or a workspace is renamed (`accounts_workspace_name`). The sign-in, password, code and email-change templates in `supabase/templates` read it, so they say "Sign in to Maximus HQ" rather than "Scalency OS".

## Roles, permissions and invite links

Migration `20261118150000_roles_and_invites`.

| Part | What it does |
|---|---|
| `account_roles` | A workspace's roles: name, description and a list of permissions. Every workspace starts with Team member, Sales rep and Viewer. |
| `account_members.role_id`, `account_invites.role_id` | The role someone has, or is invited with. Owners and admins have no role: they can do everything. Members with no role keep the default member access. |
| Permissions | `contacts.view_all`, `contacts.edit`, `contacts.delete`, `deals.edit`, `pipeline.manage`, `inbox.send`, `workflows.manage`, `settings.manage`, `team.manage` (`all_permissions()`). |
| `my_permissions(account)`, `has_permission(account, perm)`, `accounts_where_i_can(perm)` | What the signed-in person can do. Policies use `accounts_where_i_can` so the check runs once per query. |
| Restrictive policies | Added on top of "members manage their accounts' records" on contacts, deals, messages, activity, tags, pipelines, stages, workflows, custom fields and values, templates, forms, webhooks, the workspace and invites. People without `contacts.view_all` only see contacts they own (and their deals, messages and activity). New contacts they add are owned by them (`contacts_own_new`). |
| `set_member_access(account, member, role, role_id)` | Changes someone's access. Needs `team.manage`. The owner can't be changed. |
| `can_manage_account(account)` | Now means `settings.manage` (used by AI setup). |
| `account_invites.token`, `expires_at` | Each invite has a private link (`/invite/<token>`) that lasts 7 days. `refresh_invite` gives it another 7 days and keeps the same link. |
| `invite_details(token)` | What the invite page shows. Callable without signing in. |
| `accept_invite_token(token)` | Joins the signed-in person to the workspace, with the invited access, if the invite was sent to their email. |

The workflow engine and webhooks run as the server, so roles don't limit them.

Migration `20261118180000_more_permissions` adds permissions for areas that are coming: `calendars.manage`, `payments.manage`, `marketing.manage`, `sites.manage`, `ai.manage` and `reporting.view`. Roles can switch them on now; each feature checks its permission when it goes live.

## Workspace rules and multi-tag steps

Migration `20261119090000_workspace_rules_multi_tags`.

- `create_workspace` now refuses people who are only members (not owner or admin) in every workspace they belong to. `can_create_workspace()` tells the app whether to show the button.
- Workflow "Add a tag" and "Remove a tag" steps take a list (`tags`). Older steps with a single `tag` still work.

## Custom access per person

Migration `20261119120000_custom_access`. `account_members.permissions` and `account_invites.permissions` hold a person's own permission list, set by ticking boxes in the access pop-up. When present it wins over their role (owners and admins still have everything). `set_member_permissions(account, member, base_role, permissions)` saves it; choosing a role again with `set_member_access` clears it. New permissions: `contacts.import`, `contacts.export`, `calls.make`.

## Pipelines upgrade

Migration `20261120090000_pipelines_upgrade`. Workspaces can have up to 20 pipelines (`pipelines.position` orders them). Deals (`opportunities`) use their existing `name`, `value_pence`, `status`, `source`, `assigned_to` (owner) and `custom` (deal fields, `custom_fields.object = 'opportunity'`), plus a new `lost_reason`. `delete_pipeline(id)` removes a pipeline only when it has no deals and isn't the last one. Workflow stage triggers and steps can use stages from any pipeline.

## Workflow branches

Migration `20261121090000_workflow_branches`.

- `workflows.graph` (jsonb) keeps the builder's layout: a tree where each If / else has named branches with their own steps. The app compiles it into `workflows.steps`, the flat list the engine runs. Workflows saved before this keep working; the builder converts them when opened.
- New step types in `steps`: `branch` (`routes` with `name`, `match` all or any, `conditions`, `goto`, plus `otherwise_name` and `otherwise_goto`) and `goto` (`target`). Jumps only go forward, so a workflow can't loop. `goto` steps aren't written to the run history; a `branch` step records which branch was taken.
- More conditions in `wf_condition`: any contact field (is, is not, contains, does not contain, empty, not empty, more than, less than), assigned user, deal value, pipeline, day of the week and time of day (in the workspace's time zone). `wf_match` checks a list with AND or OR. Helpers: `wf_compare`, `wf_step_index`. None of these can be called from the app directly.

## Editable home page and pipeline triggers

Migration `20261122090000_dashboard_and_triggers`.

- `accounts.dashboard` (jsonb) holds the workspace's home page layout: a list of widgets (`id`, `type`, `size`, `settings`). Empty means the default layout. `save_dashboard(account, layout)` saves it and needs `settings.manage`.
- Workflow triggers can now be `deal_created` (optionally in one pipeline), `stage_entered` with `stage_id = 'any'` plus a `pipeline_id` (any stage move in that pipeline), and `deal_won` / `deal_lost` limited to one pipeline. New workflows start with trigger `none` and can't be turned on until one is chosen.

## Forms

Migration `20261123090000_forms`.

- Reuses `forms` and `form_submissions`. `forms.definition` holds the fields, heading, button, thank-you message, consent box and style. New columns: `tags` (added to everyone who submits), `stage_id` (optional deal in that stage), `redirect_url` (https thank-you page).
- `form_submissions.status` can now be `submitted` (one-step forms). `answers` keeps `{ fields: [{label, value}], consent }`; `tracking` keeps the page, UTM tags and a hashed visitor id used to limit repeat sends.
- Building forms needs `sites.manage`. Public submissions go through `/api/forms/<id>` with the service key, so nothing public is opened in the database.
- New workflow trigger `form_submitted` (optionally `form_id`), fired by `workflows_on_form_submitted`.

## Form Studio (forms version 2)

Migration `20261124090000_forms_v2`.

- `forms.definition` is now version 2: steps, each with rows of one to four columns, each column holding blocks (questions, headings, text, images, dividers, spacers). It also keeps show-when rules, points per answer, the qualify settings (minimum score and what good-fit and not-a-fit people see), the style, consent and "save people who stop part way". Older version 1 forms are upgraded when they're opened.
- `form_submissions`: people who stop part way are saved as `started` with a resume token in `tracking.resume` (indexed by `form_submissions_resume_idx`). Finished ones become `submitted`, or `qualified` / `unqualified` when the form scores leads, with the score in `answers.score` and the reason in `disqualified_by`.
- `workflows_on_form_submitted` now starts "Form submitted" workflows for `submitted`, `qualified` and `unqualified`, never for `started`.
- New table `ai_form_runs`: one row per "Build with AI" draft (`account_id`, `created_by`, `prompt`, `created_at`), used for the daily limit in the `ai-form` edge function. Only people with `sites.manage` in that workspace can read or add rows.

## Forms: views, uploads and alerts

Migration `20261125090000_forms_pro`.

- `form_stats`: page views per form per day (`form_id`, `account_id`, `day`, `views`), counted by the app's server through `count_form_view(form)` (live forms only). The Forms page shows views and conversion from it.
- `form_uploads`: files and signatures people attach to a form (`path` in the private storage bucket `form-uploads`, `name`, `size`, `content_type`). Team members of that workspace get short-lived links; the public can't read anything.
- `form_post_to_chat(account, contact, message)`: posts a new-submission alert in the workspace's #leads team chat. Server only.
- Public form addresses: `/f/<form id>` (embeds) and `/f/<workspace short name>/<form link name>` (shared links, using `accounts.slug` and `forms.slug`).

## Server access

Migration `20261126090000_server_access`. Newer Supabase projects don't give the server role (`service_role`, the secret key) access to new tables automatically. This grants it on everything in `public`, now and for future tables, so public forms, embeds, webhooks and the workflow clock work. The secret key is only ever used on the server.

## Conditions, message fields and teammate names

Migration `20261127090000_conditions_and_fields`.

- `member_directory(account)`: everyone in a workspace with a usable name, falling back to their sign-up name or email. Members of that workspace only.
- `render_template` now also fills `{{tags}}`, `{{added_date}}`, `{{today}}`, `{{weekday}}`, `{{year}}`, and the latest deal: `{{deal_name}}`, `{{deal_value}}`, `{{deal_stage}}`, `{{deal_status}}`, `{{pipeline}}`.
- `wf_condition` (If / else) adds: `email_unsubscribed`, `sms_unsubscribed`, `contact_age` (days since added), `reply_contains`, `reply_channel`, `submitted_form`, `in_workflow`, `finished_workflow`, `has_open_deal`, `deal_owner_is`, `day_of_month`, `date_is`.

## Email senders

Migration `20261128090000_email_senders`.

- `email_senders`: a workspace's own sending addresses. `kind` is `smtp` (their mailbox: host, port, security, login, and `smtp_secret`, the password encrypted by the app with AES-256-GCM) or `domain` (their domain verified with Resend: `provider_domain_id`, `dns_records`). `status` is pending, verified or failed. One `is_default` per workspace; a domain can only belong to one workspace.
- People with `settings.manage` can read their workspace's senders, never `smtp_secret`. All changes go through the server.
- `messages.sender_id`: which sender an email went out from (empty means Scalency's own address).

## Sign-in codes

Migration `20261129090000_login_codes`.

- `login_codes`: a hash of each 6-digit code emailed after a password sign-in, which sign-in it's for (`session_at`), tries and expiry (10 minutes). Server only. `prune_login_codes()` clears codes older than 2 days.

## Sites and pages

Migration `20261130090000_sites_and_pages`.

- `sites`: a landing page, funnel or website in a workspace. `kind` is page, funnel or website; `slug` is unique per workspace and makes the public link `/p/<workspace>/<slug>`; `status` is draft, live or archived; `settings` holds site-wide options.
- `site_pages`: the pages of a site, in `position` order. `slug` is empty for the first (home) page. `definition` is the page layout (sections, rows, columns, blocks, theme, SEO and tracking), checked by the app before saving.
- `page_stats`: views per page per day. `count_page_view(target_page)` adds one; only the server can call it.
- Members can read their workspace's sites; changes need `sites.manage`. Live pages are read by the server for the public link.
- Storage bucket `page-media`: public pictures for pages (5MB, jpeg, png, webp, gif), saved under `<workspace>/` by the server after checking the file.

## Funnels, websites, own domains, form folders and email replies

Migration `20261201090000_funnels_websites`.

- **Funnels** are sites of kind `funnel`: pages in steps, in `site_pages.position` order. Buttons can link to `@next` (the next step) or `@page:<id>`, and a form block set to "go to the next step" moves people on once it's sent. Visitors' ad tags (utm_ and click IDs) follow them from step to step.
- `page_stats.submissions`: forms sent from each page per day. `count_page_submit(target_page, target_account)` adds one; the form and the page must be in the same workspace. Server only.
- **Websites** are sites of kind `website`. The shared header and footer are kept in `sites.settings` (`header`, `footer`, checked like a page). `site_pages.in_menu` says which pages a menu set to "list the pages automatically" shows. The first page is always the home page (empty link name).
- `site_domains`: a client's own domain for a site, like www.theirbusiness.co.uk. `token` is the value of the TXT record `_scalency.<domain>` that proves they own it; `status` becomes `verified` once that record and the CNAME (or A record for a bare domain) are found. `hosting` says whether the domain was added to the Netlify site (`added`) or must be added by hand (`manual`). One domain can belong to only one site. Members can read; changes go through the server. The clock re-checks new domains every 10 minutes for 3 days.
- `forms.folder`: a simple folder name ('' means no folder).
- `email_senders.imap_*`: reading replies from a connected mailbox. `imap_last_uid` and `imap_uid_validity` say where the inbox is up to (the first check only notes that, so old emails aren't imported). `imap_enabled` switches it off; `imap_error` explains a problem. Replies from contacts are saved in `messages` as inbound email (`provider` = `imap`).

## AI setter

Migration `20261202090000_ai_setter`. The AI itself runs in the Supabase function `ai-setter`; it works either inside a client's GoHighLevel sub-account (GHL's calendar, numbers and inbox) or inside Scalency itself (see SQL-23 below).

- `setter_agents`: one AI setter per business. `business` holds the details the AI may state (business type, business name, first step it books, services and prices, offer, payment options, policies, proof, tone) and the business's own `instructions` for the AI. `rules` holds opening hours, follow-up days, minimum notice, whether to create tasks for the team, and `syncContacts` (copy each new GHL lead into contacts). `status` is off, test (only contacts tagged `ai-test`) or live. `ghl_*` is the GHL connection: location, calendar, pipeline and stage IDs. `ghl_token` is the Private Integration key, encrypted by the function; `webhook_key` is part of the webhook addresses. People can't read either column; the function gives the webhook addresses to people with "Manage AI".
- `setter_threads`: one conversation per lead (unique per setter and GHL contact). `state`: active, booked, handed_over, stopped, paused (a team member replied themselves) or finished (no reply after every follow-up). `next_action` and `next_action_at` say when the first text or the next follow-up is due; `reply_token` makes several texts in a row get one answer; `sent_ids` are the GHL message IDs the AI sent.
- `setter_turns`: every message in and out and what the AI did (booked, handed over...). Test chat turns have `is_test` set, no thread, and are only used for the daily limit (300).
- `setter_clock` and `claim_setter_tick()`: stop the follow-up clock running twice within 45 seconds. Server only.
- Members can read setters and conversations; "Manage AI" (`ai.manage`) can change them.
- Lead reactivation (SQL-12, `20261204090000_setter_reactivation.sql`): `setter_threads.origin` says how a conversation started (`lead`, `reply` or `reactivation`), and `next_action` can be `reactivate`. Reactivation queues old GHL leads by tag, spaced out within opening hours, with at most 2 follow-ups.
- Brain, handoffs and results (SQL-13, `20261205090000_setter_brain_handoffs.sql`): `setter_threads` gains `lead_score` (0 to 100), `qualification` (what the AI has learnt: treatment, timeline, budget, age confirmed...), `first_reply_at` (speed to lead), `appointment_id` (the GHL appointment, so the AI can move or cancel it), `guardrail_flags` (how many times the safety rules stepped in) and `appointment_status` with `appointment_status_at` (confirmed, showed, noshow, cancelled, from the optional appointment status webhook).
- `setter_handoffs`: the setter console queue. One row per handoff with `category` (person, high_value, stalled, price, medical, complication, complaint, appointment, question, other), `priority` (urgent, high, medium), `reason`, `summary`, `status` (open, claimed, done), who claimed it and when, and the `outcome`. Workspace members can read; people with `inbox.send` or `ai.manage` can claim and close. The edge function never opens a second handoff of the same category for a thread while one is open.
- Growth features (SQL-14, `20261206090000_setter_growth.sql`): `setter_threads` gains `lead_source` (where the lead came from, for revenue by channel), `treatment`, `revenue` (from the appointment status webhook's value, or the setter's average treatment value), `showed_at` and `rebook_at`. `origin` can now also be `missed_call` or `rebooking`, and `next_action` can be `missed_call`, `review` or `rebook`. Journeys, alert words, missed-call text-back, review and rebooking settings and Voice AI settings live in `setter_agents.rules`; the review link, average value and guarantee live in `setter_agents.business` (no new columns).
- `setter_knowledge`: the Knowledge bank. Questions and answers per setter, with `source` (manual, website, document) and `approved`. The AI only uses approved answers. Workspace members can read; people with `ai.manage` can add, change and delete.
- Show-up, QA, voice and studio (SQL-15, `20261207090000_platform_complete.sql`): `setter_threads` gains `confirmed_at`, `reminder_step` (last reminder sent: 0 = 3 days, 1 = 48 hours, 2 = 24 hours, 3 = 2 hours) and the QA grade (`qa_score`, `qa_notes`, `qa_at`); `next_action` can be `reminder` or `noshow`. Show-up, waitlist, behaviour, consent and voice settings live in `setter_agents.rules`; the spec pipeline stages in `setter_agents.ghl_stages`.
- `setter_calls`: Voice AI calls (Vapi or Retell) with duration, summary, transcript and recording link. Written by the ai-setter function; members can read.
- `setter_lab_runs`: Test lab results (the 50-conversation test), one row per run with its checks and grade.
- `setter_versions`: every save of an AI setter's business details and rules (the 40 newest are kept), for Restore.
- `creatives`: Creative studio copy with its UK ad-rules check and status (draft, in_review, approved, rejected). Approving needs `settings.manage`.
- `ad_spend`: ad spend per lead source and month, for cost per lead, booking and shown consult on Revenue.
- Team replies and audits (SQL-16, `20261208090000_team_replies_audits.sql`): `setter_turns.role` can be `team` (a message a team member sent from the command centre). `audits`: saved AI opportunity audit reports per workspace (intake answers, report, monthly total).
- Contacts copied from GHL (SQL-11, `20261203090000_ghl_contacts.sql`): the AI setter can import a sub-account's contacts and copies each new GHL lead in, one way only. They have `source = 'GHL'` and `custom ->> 'ghl_id'` (indexed). They're matched to existing contacts by GHL ID, email or phone, and never get consent set. They don't start Scalency workflows (contact created, tag added or removed), because GHL stays in charge of messaging them.
- Setter inside Scalency (SQL-23, `20261212090000_setter_in_scalency.sql`): `setter_agents.engine` is `ghl` (the default, as before) or `scalency`, and `calendar_id` is the Scalency booking page a Scalency setter books into. `setter_threads.contact_id` links a conversation to a Scalency contact (its `ghl_contact_id` is then `sc:` plus the contact ID, so the unique rule still holds), and `pending_reply_at` says a reply is waiting for an answer. Three triggers drive it: adding the tag "AI setter" to a contact starts (or restarts) a conversation with the workspace's newest Scalency setter that isn't off, and removing it stops one that hasn't booked (`setter_on_tag`); an inbound message from that contact sets `pending_reply_at` (`setter_on_inbound`); and a booking for that contact marks the conversation booked and ends the follow-ups (`setter_on_booking`). The function sends through the `messages` table, so the platform delivers from the workspace's own mailbox or domain, and test mode works as for workflows. `chat_channel_for` can now be called by the server role, for hand-over alerts in the Leads chat. SQL-24 (`20261212100000_setter_engine_grants.sql`) lets members read `engine` and `calendar_id`, and "Manage AI" change them.

## Calendar

Migration `20261209090000_calendar` (SQL-18). Scalency's own calendar: booking pages, working hours, appointments, and connections to Google Calendar (with Meet), Outlook (with Teams) and Calendly.

- `calendars`: a booking page. Its name and link name (`slug`, unique per workspace), length, start-time step, gaps before and after, minimum notice, how far ahead people can book, daily limit per person, location (`google_meet`, `teams`, `phone`, `in_person`, `link` or `none`), extra `questions`, the pipeline stage a booking moves the deal to (`stage_id`), tags, the confirmation email and team alert switches, a thank-you message or redirect, colour and `status` (active, paused, archived). `kind` is `one` (always the first person) or `round_robin` (the free person booked least recently).
- `calendar_members`: who takes bookings on each calendar, with `priority` (0 pauses them) and `last_booked_at` for the round robin.
- `calendar_availability`: each person's working hours per workspace: `timezone`, `weekly` (weekday to time ranges) and `overrides` (days off or special hours).
- `calendar_connections`: one per person per provider. Tokens are encrypted by the app (`token_sealed`, `refresh_sealed`), and the browser can never read those columns. `check_conflicts` blocks busy times; `add_bookings` writes bookings in. Calendly connections are read only: their bookings are imported every 5 minutes.
- `appointments`: every booking, from a booking page, the team, Calendly or (later) the AI. Times, `status` (booked, confirmed, showed, no_show, cancelled), `source`, who it's with (`assigned_to`), the contact and deal, location and `meeting_url`, answers, notes, the matching outside event (`external_provider`, `external_id`, `external_calendar`) and `manage_token` for the booker's reschedule or cancel link (`/booking/<token>`).
- Access: members can see calendars and appointments; "Manage calendars" (`calendars.manage`) can change booking pages and anyone's bookings and hours; people can always change their own hours and the bookings assigned to them. Connections are added and changed by the server only.
- Clear example setter text (SQL-27, `20261215090000_clear_example_setter_text.sql`): a data clean-up only, no new columns. Setters still named "Glow Aesthetics" lose the example med spa text (services, prices, offer, policies, proof, tone, name, location); any box someone changed keeps its text. New setters now start blank and show examples as grey hints.
- Workspace branding (SQL-26, `20261214090000_workspace_branding.sql`): `accounts.branding` holds the workspace's own look as `{ logo, color, sidebar, font }`: a logo uploaded to the public `page-media` bucket (under the workspace's ID), a hex colour (blank means Scalency blue), the menu style (`colour` or `dark`) and a font name. Set in Settings, Branding by people who can change settings; everyone in the workspace sees it.
- Calendars like GHL (SQL-25, `20261213090000_calendar_groups_staff_location.sql`): `calendar_groups` (a name per workspace) and `calendars.group_id` group calendars on the Calendars list. Meeting places now also include `zoom` (their Zoom link) and `ask_booker` (the person booking says where), alongside Google Meet, Teams, phone, full address (`in_person`) and custom link (`link`). `calendar_members.location_type` and `location_value` give each team member their own meeting place on a calendar; blank means the calendar's own. Members can read groups; "Manage calendars" can change them.
- Workflows: new triggers `appointment_booked`, `appointment_cancelled`, `appointment_no_show` and `appointment_showed` (each with an optional `calendar_id`), fired by `workflows_on_appointment()`. Enrolments remember the appointment (`event_at`, `context.appointment_id`): a reschedule moves their timers and a cancellation ends them. New step `wait_appointment` (wait until a set time before or after the appointment, skipped if already past) in `run_due_workflows`.
- Message fields: `{{appointment_date}}`, `{{appointment_time}}`, `{{appointment_timezone}}`, `{{appointment_with}}`, `{{appointment_title}}`, `{{appointment_location}}`, `{{meeting_link}}` and `{{manage_link}}`, filled by `render_appointment_fields()` from the contact's next booking.


## Appointment conditions (20261210100000_appointment_conditions.sql)

- `wf_condition` gains two If / else checks: `has_appointment` (a booking still to come, status booked or confirmed; optional `value` = calendar id) and `appointment_status` (their latest appointment by start time is `booked`, `showed`, `no_show` or `cancelled`; confirmed counts as booked).

## Trigger filters (20261211090000_trigger_filters.sql)

- A workflow's `trigger` can carry `filters` (a list of If / else conditions, same shape as `wf_condition` uses) and `filter_match` (`all` or `any`). `workflow_enrollment_filters`, a before-insert trigger on `workflow_enrollments`, drops the enrolment when the filters don't pass at that moment. Every trigger enrols through `enroll_contact`, so this covers them all.
- `enroll_contact_by_hand(workflow, contact)`: adding someone by hand skips the filters (sets `scalency.by_hand` for the call).

## Phone (20261216090000_phone_system.sql)

Telnyx is the phone line behind the scenes; customers only see Scalency.

- `phone_numbers`: numbers a workspace owns. `provider` is `telnyx` (real) or `practice` (free, can't ring). `status` pending (waiting for approval, e.g. UK address checks), active or released. `record_calls`, optional `forward_to` mobile. Members read; people with settings access can change label, recording and forwarding. Buying and releasing go through the server.
- `calls`: every call made or received, with who placed it, `status`, `outcome`, `notes`, `duration_seconds` and `recording_path` (in the private `call-recordings` bucket, played through `/api/phone/recordings/[id]`). Members read; people with `calls.make` can write outcome and notes only. The server and the webhook (`/api/inbound/telnyx`) set everything else.
- `phone_credentials`: each workspace's browser phone login on the phone line, so incoming calls only ring that workspace. Server only.
- `calls.record_requested` (SQL-29): the dialler's "Record this call" choice (null means use the number's setting). `calls.recording_on`: recording right now; changed with Record / Stop in the call window.
- Test mode: real calls ring the workspace's test phone instead of the lead.

## Scalency first (20261218090000_scalency_first.sql, SQL-30)
- `setter_agents.engine` now defaults to `scalency`. Setters that were never connected to a GHL sub-account were moved to `scalency`. Setters already connected to GHL keep working there.
- `accounts.test_mode` defaults to false, and the trigger `accounts_start_live` makes every new workspace start live. Existing workspaces keep their setting. Only Scalency's own team (PLATFORM_ADMIN_EMAILS) sees the test mode switch and banner.

## Channels, website chat and call transcripts (20261219090000_channels_widget_dialer.sql, SQL-31)
- `messages.channel` can now be `email`, `sms`, `whatsapp`, `instagram`, `messenger` or `chat`. Only emails need a subject (`messages_subject_check`).
- `setter_on_inbound()` remembers which channel the lead wrote on, so the AI setter answers on the same one.
- `chat_widgets`: one per workspace. `public_key` goes in the website snippet (`/widget/<key>`). Members read it; owners and admins create and edit it.
- `chat_sessions`: one per website visitor (a random token kept in their browser), linked to the contact. Server only.
- `channel_connections`: a workspace's WhatsApp number (phone number id), Facebook page or Instagram account, with its Meta access token sealed (AES-GCM, `lib/secret-box.ts`). Server only; the token is never sent to the browser.
- `contact_handles`: how a contact is known on WhatsApp, Instagram, Messenger or website chat, so replies reach the right person. Server only.
- `calls.ai_score` (0 to 100), `calls.ai_tips` (up to 3 tips) and `calls.transcript_status` sit next to the existing `transcript` and `summary`. `append_call_transcript(call, line)` adds live transcript lines (service role only).

## Payments, proposals, onboarding, outbound and marketing (20261220090000_package_b.sql, SQL-32)

Every table has `account_id` and row-level security by permission: payments tables need `payments.manage`, proposals and onboarding need `deals.edit`, outbound and marketing need `marketing.manage`, and blog posts need `sites.manage`. Public pages under `/go/...` read through the server only (secret key), never from the browser.

Payments
- `payment_settings`: one row per workspace: business name, address, VAT number, bank details, currency, invoice prefix and next number, `tag_on_paid`, `remind_overdue`. `stripe_key_sealed` is the workspace's own Stripe secret key, sealed (AES-GCM); the browser can't read or write it (column grants). `stripe_ready` says it's connected.
- `products`: services and prices (`price_pence`, `interval` one_off, month or year).
- `invoices`: `number` (from `next_invoice_number(account)`), `items` (name, qty, price_pence), `total_pence`, `status` draft, sent, paid or void, `due_on`, `public_key` for `/go/invoice/<key>`. `recurring` (month or year) with `next_issue_on`: the clock copies it into a new invoice and emails it. `stripe_session_id` is the open card payment.
- `payment_links`: a fixed amount anyone can pay at `/go/pay/<key>`; `tag_on_pay` tags payers.
- `payments`: every payment (Stripe, bank, cash, other) and refund. Amounts can't be edited from the browser; refunds go through the server.

Sales
- `proposals`: intro, `sections` (heading, body), `items`, `terms`, `valid_until`, `public_key` for `/go/proposal/<key>`. Status draft, sent, viewed, accepted or declined. Accepting records `signer_name`, `signed_at` and `signer_ip`, tags the contact (`tag_on_accept`), adds a task and, with `make_invoice`, creates and emails the first invoice (`invoice_id`).
- `onboarding_templates` (`steps`: title, kind task, question or link, help, url) and `onboardings` (a copy of the steps with answers and done flags, `public_key` for `/go/start/<key>`). Finishing tags the contact "Onboarding complete".

Outbound
- `lead_searches`: each search (niche, area, source google or companies_house, how many found).
- `outbound_leads`: businesses found or added by hand: company, website, phone, email, address, rating, company number, `score` (0 to 100), `research` (summary, issues, angle, decision maker), `research_queued` (the clock researches a few each minute), `status` new, researched, in_sequence, replied, interested, booked or not_fit, and `contact_id` once they're in a sequence.
- `outbound_sequences`: up to 6 email `steps` (delay_days, subject, body), `offer`, `personalise` (AI rewrites each email), optional `video_link_id`, `tag_on_interested`.
- `outbound_enrolments`: one per lead per sequence: current `step`, `next_send_at`, `sender_id` (the mailbox it goes from), `status` active, replied, finished, stopped or failed, and the AI's `reply_kind` and `reply_summary`.
- `outbound_on_reply()` (trigger on `messages`): an inbound message from the contact stops their active sequences straight away.
- `mailbox_limits`: per sending mailbox (`email_senders`): `outbound` on or off, `daily_limit`, `warmup` (5 a day, then 3 more each day).
- `messages.sender_id` can be set before sending, so a cold email leaves from the chosen mailbox (`deliverPending` respects it).
- `video_links` and `video_views`: a page at `/go/watch/<key>?c=<contact>` for a Loom or YouTube video; a view tags the contact (`tag_on_view`).
- `upwork_jobs`: pasted jobs with an AI `score`, `fit_notes`, draft `proposal` and status.

Marketing
- `broadcasts` and `broadcast_recipients`: email and text campaigns. `audience` is everyone or contacts with tags, minus excluded tags; test contacts and unsubscribed people are left out. The clock queues 150 a minute; texts only between 8am and 9pm UK time. Marketing emails get an unsubscribe link (`/go/unsubscribe/<token>`); texts get "Reply STOP".
- `social_posts`: `networks` (facebook, instagram, linkedin, tiktok, google), `body`, `image_url`, `scheduled_at`, `status`, `results`. Facebook and Instagram post through the workspace's Meta connection; the others become a task.
- `link_pages`: link in bio at `/go/links/<workspace>/<slug>`, with `views` and clicks counted per link.
- `quizzes` and `quiz_responses`: questions with answers worth points (and optional tags), results by score, `tag_on_complete`; public at `/go/quiz/<workspace>/<slug>`.
- `webinars` and `webinar_registrants`: sign-up page at `/go/event/<workspace>/<slug>`, confirmation, day-before and hour-before reminders, and the replay email.
- `blog_posts`: posts and location pages (`kind`), markdown `body`, `seo_title`, `meta_description`, draft or published; public at `/go/blog/<workspace>`.

## Not in this version yet

Team notifications settings (Slack) and the client portal. They'll be added as new migrations when we build those parts.
