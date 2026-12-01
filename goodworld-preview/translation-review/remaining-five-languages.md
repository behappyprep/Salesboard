# GoodWorld: remaining five minority-language UI translations

Scope: task 3 only. Do not mix with story translations (task 4).
Updated: 2026-12-01.

## Source and completeness rules

The selector advertises **70 languages**, but **65** currently have complete
machine-readable reader, account, and notification dictionaries. Five have
English fallback. A complete technical UI locale requires:

- all **65** `BASE` reader strings in `i18n.js`;
- all **40** account/password-recovery strings in `ui-translations.js`;
- all **31** privacy, reset, and error messages in `ui-status-sources.json`;
- all **115** informational-page strings in the relevant
  `info-page-translations-NN.json` shard.

Candidate packs go in `ui-additional-locales.js`; notification packs go in
`ui-status-locales.js`. For high-risk account, privacy, and payment text,
native-language review is required. Do not copy a related language and label it
as the target language. Preserve `GoodWorld`, `%ASSET%`, `%NETWORK%`, URLs,
and the meaning of refund/tax/privacy/irreversibility language.

Only mark `review_status: native_reviewed` after a competent fluent reviewer
has checked the whole language. Structural completeness alone is not proof of
accuracy; the automated audit does not certify native-language quality.

## Five locales still blocked

| Code | Locale / target variety | Specialised translation path | Blocker |
|---|---|---|---|
| `rm` | Romansh, standard **Rumantsch Grischun** | Lia Rumantscha / UZH ALAS, https://alas.liarumantscha.ch/ ; Swiss RTR terminology sources | ALAS is a free interactive translator; no documented public bulk API. Idiom selection and native review needed. |
| `kw` | Cornish, **Standard Written Form** | Cornwall Council official service, https://www.cornwall.gov.uk/cornishtranslation | Free service covers short pieces only; complete UI plus legal text needs a translator. |
| `hsb` | Upper Sorbian | WITAJ / sotra, https://sotra.app/ | Full web-service use requires an API key, or local specialised translation model and human review. |
| `dsb` | Lower Sorbian | WITAJ / sotra, https://sotra.app/ | Same API/review requirement; do not substitute Upper Sorbian. |
| `rue` | Rusyn | Local varieties and vocabulary resources: https://www.orynycz.com/rusyn-translator/ | Standard/variety must be confirmed before a complete and accurate public UI; no validated batch access. |

References describe possible providers, not completed, paid, or authorized
translation work. Do not claim that a link alone proves translation quality.

## Acceptance checks before enabling any of these five locales

1. Save full dictionary, account, notice and information-page translations.
2. Run `node goodworld-preview/audit-ui-locales.mjs --json`.
3. Check language variety, brand preservation, copy-paste token markers,
   password-reset confidentiality, donation tax disclosure, and photo-credit terms
   with a fluent reviewer. Track review and date.
4. Verify language switch on home, story page and all five info pages, desktop
   and mobile. Verify login/reset and analytics consent.
5. Check Render deploy and publicly served assets; never equate a GitHub commit
   with a live deployment.

The current five language-selector options explicitly say `English fallback`
and a visible notice explains why the content remains in English.
