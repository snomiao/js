# my-version

Prints my package.json version. depends working dir.

## Usage

```shell
# shell

npm i -g my-version

my-version
# 0.2.5

npx my-version
# 0.2.5
```

```javascript
// javascript
import { myVersion } from "my-version";

...

if (args["--version"]) console.log(`v${await myVersion()}`)
```

## Native npm release

`my-version --cli-version` prints the version of the installed tool. The native CLI looks in the current directory and its ancestors for the nearest package manifest. It handles ordinary version strings in supported manifests. The packaged JavaScript preserves npm normalization and diagnostics for other manifests. Set `MY_VERSION_NO_NATIVE=1` to use that implementation explicitly. The existing library entry points continue to use JavaScript.

The npm launcher prefers Bun and selects Node at install time where Bun is absent. On a Node-only machine, skipping install scripts leaves a Bun shebang and the CLI fails to start. pnpm 10+ users need to approve the postinstall. With pnpm 11+, project installs can fail for an unapproved build, including library-only installs on machines with Bun. Version 1.4.123 installed without a lifecycle script.

The `my-version native npm packages` workflow builds six platforms and rehearses installs on pull requests and manual runs. To publish, configure the npm trusted publisher for this repository and `my-version-rust.yml`, bump the manifest to an unused stable version (the existing 1.4.240 tag is already taken), and push the matching `my-version-v<version>` tag. The workflow publishes and verifies only this package. The shared main-branch release script skips it.

## Reference

- [pkg-dir - npm](https://www.npmjs.com/package/pkg-dir)

## About

### License

GPLv3 - [The GNU General Public License v3.0 - GNU Project - Free Software Foundation](https://www.gnu.org/licenses/gpl-3.0.en.html)

### Author

Author: snomiao <snomiao@gmail.com>
Website: [snomiao.com](https://snomiao.com)

### Sponsors

- None yet.

Claim your sponsorship by donating snomiao <[Email: snomiao@gmail.com](mailto:snomiao@gmail.com)>

### Contribute

The main repo is in [here](https://github.com/snomiao/js#readme), any issue and PR's welcome.
