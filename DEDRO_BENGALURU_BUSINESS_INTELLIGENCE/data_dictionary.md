# Data dictionary

Every table starts with `bi_`. Members see a line only when its `publication_status` is `approved`.

| Word | What it means |
|---|---|
| `verification_status` | `unverified`, `single_source`, `multiple_sources`, `officially_verified`, `company_confirmed`, `disputed`, `outdated` |
| `publication_status` | `pending` (nobody sees it), `approved` (members see it), `rejected`, `archived` |
| `location_type` | `registered_office`, `operational_headquarters`, `branch_only` (head office elsewhere), `founded_then_moved`, `not_confirmed` |
| `date_precision` | `day`, `month` or `year`: how exactly the date is known |
| empty value | We do not know it. It is never filled with a guess |

## bi_sources

Where facts come from, with the licence of each place.

| Column | Type |
|---|---|
| `id` | uuid |
| `source_name` | text |
| `source_type` | text |
| `source_url` | text |
| `publisher` | text |
| `publication_date` | date |
| `access_date` | date |
| `licence_name` | text |
| `licence_url` | text |
| `commercial_reuse_allowed` | boolean |
| `attribution_required` | boolean |
| `usage_restrictions` | text |
| `notes` | text |
| `created_at` | timestamptz |

## bi_companies

One line per company.

| Column | Type |
|---|---|
| `id` | uuid |
| `ext_id` | text |
| `company_name` | text |
| `legal_entity_name` | text |
| `cin` | text |
| `website` | text |
| `founded_date` | date |
| `founded_year` | int |
| `incorporation_date` | date |
| `industry` | text |
| `sub_industry` | text |
| `company_description` | text |
| `registered_office` | text |
| `operational_headquarters` | text |
| `city` | text |
| `state` | text |
| `country` | text |
| `location_type` | text |
| `location_evidence` | text |
| `dpiit_recognised` | boolean |
| `dpiit_recognition_date` | date |
| `company_status` | text |
| `company_status_as_of` | date |
| `company_class` | text |
| `company_category` | text |
| `authorised_capital` | numeric |
| `paid_up_capital` | numeric |
| `logo_url` | text |
| `source_url` | text |
| `verification_status` | text |
| `last_verified_at` | timestamptz |
| `is_demo` | boolean |
| `is_historical` | boolean |
| `publication_status` | text |
| `created_at` | timestamptz |
| `updated_at` | timestamptz |

## bi_startups

Extra start-up facts for a company.

| Column | Type |
|---|---|
| `id` | uuid |
| `company_id` | uuid |
| `startup_name` | text |
| `founding_year` | int |
| `sector` | text |
| `sub_sector` | text |
| `startup_stage` | text |
| `dpiit_status` | text |
| `recognition_date` | date |
| `incubator` | text |
| `accelerator` | text |
| `headquarters` | text |
| `website` | text |
| `source_url` | text |
| `verification_status` | text |
| `created_at` | timestamptz |

## bi_company_events

One line per event (money raised, product, office, closure).

| Column | Type |
|---|---|
| `id` | uuid |
| `ext_id` | text |
| `company_id` | uuid |
| `event_type` | text |
| `event_title` | text |
| `event_description` | text |
| `event_date` | date |
| `date_precision` | text |
| `announcement_date` | date |
| `source_url` | text |
| `second_source_url` | text |
| `notes` | text |
| `verification_status` | text |
| `publication_status` | text |
| `created_at` | timestamptz |

## bi_funding_rounds

The money part of a funding event.

| Column | Type |
|---|---|
| `id` | uuid |
| `event_id` | uuid |
| `company_id` | uuid |
| `funding_date` | date |
| `funding_stage` | text |
| `funding_amount` | numeric |
| `currency` | text |
| `funding_amount_inr` | numeric |
| `lead_investor` | text |
| `participating_investors` | text |
| `funding_description` | text |
| `source_url` | text |
| `announcement_date` | date |
| `verification_status` | text |
| `created_at` | timestamptz |

## bi_annual_statistics

Yearly numbers for the city or the state.

| Column | Type |
|---|---|
| `id` | uuid |
| `year` | int |
| `geography` | text |
| `industry` | text |
| `metric_name` | text |
| `metric_value` | numeric |
| `metric_unit` | text |
| `reporting_period` | text |
| `source_url` | text |
| `methodology` | text |
| `verification_status` | text |
| `publication_status` | text |
| `created_at` | timestamptz |

## bi_feed_posts

The short text members may see after approval.

| Column | Type |
|---|---|
| `id` | uuid |
| `company_id` | uuid |
| `event_id` | uuid |
| `headline` | text |
| `summary` | text |
| `category` | text |
| `event_date` | date |
| `date_precision` | text |
| `publication_date` | timestamptz |
| `source_url` | text |
| `image_url` | text |
| `verification_status` | text |
| `historical_label` | text |
| `publication_status` | text |
| `created_at` | timestamptz |

## bi_verification_logs

Who changed a status, when and why.

| Column | Type |
|---|---|
| `id` | bigint |
| `record_type` | text |
| `record_id` | uuid |
| `previous_status` | text |
| `new_status` | text |
| `reviewer` | uuid |
| `verification_notes` | text |
| `source_url` | text |
| `verified_at` | timestamptz |

## bi_import_logs

What each import brought in and left out.

| Column | Type |
|---|---|
| `id` | bigint |
| `source` | text |
| `collected_on` | date |
| `records_found` | int |
| `imported` | int |
| `rejected` | int |
| `needs_review` | int |
| `duplicates` | int |
| `errors` | text |
| `created_at` | timestamptz |
