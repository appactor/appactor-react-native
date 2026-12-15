# Customer Attributes And Profile Context

The React Native SDK mirrors the current Flutter and native AppActor attribute surface, separating developer custom attributes from reserved system profile context.

## Developer Custom Attributes

Use `setAttribute()`, `setAttributes()`, and `unsetAttribute()` for app-defined custom fields:

```ts
import { AppActor, AppActorAttributeValue } from 'appactor-react-native';

await AppActor.instance.setAttributes({
  plan: 'pro',
  trial: true,
  last_seen: new Date(),
  flags: AppActorAttributeValue.boolList([true, false]),
});

await AppActor.instance.unsetAttribute('legacy_plan');
```

`setAttributes()` accepts either a plain object or any iterable of `[key, value]` entries:

```ts
await AppActor.instance.setAttributes(
  new Map([
    ['plan', 'pro'],
    ['trial', true],
  ])
);
```

Custom keys must be plain developer keys:

- no empty keys
- max length `64`
- allowed characters: `A-Z`, `a-z`, `0-9`, `_`, `.`, `:`, `-`
- no `$` prefix
- no `appactor.` prefix
- no `integration.` prefix
- no legacy reserved aliases like `appVersion`, `platform`, or `userCountry`

Supported custom values:

- string
- finite number
- boolean
- flat string lists such as arrays or `Set`
- flat number lists such as arrays or `Set`
- flat boolean lists such as arrays or `Set`
- `Date`

Dates are encoded as:

```json
{ "value": "2026-05-16T12:00:00.000Z", "valueType": "date" }
```

`null` is rejected for custom writes so deletes stay explicit through `unsetAttribute(key)`.

## Reserved Profile Helpers

Use reserved profile helpers for AppActor-owned profile fields:

```ts
await AppActor.instance.setEmail('user@example.com');
await AppActor.instance.setDisplayName('Ada Lovelace');
await AppActor.instance.setPhoneNumber('+15551234567');
```

Passing `null` to nullable helpers clears that reserved field.

During `configure()`, the native SDK automatically sends privacy-safe profile context such as:

- platform
- app version
- SDK version
- OS version
- device model
- bundle or package identifier
- locale
- timezone
