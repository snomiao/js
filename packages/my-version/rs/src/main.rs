//! Print the normalized version of the nearest package.json.
mod js_fallback;

use js_fallback::HandBack;
use serde_json::Value;
use std::{env, fs, io::Write, path::Path};

fn safe_name(name: &str) -> bool {
    let simple = |s: &str| {
        !s.is_empty()
            && !s.starts_with(['.', '_'])
            && s.bytes()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || b"._-".contains(&c))
    };
    if name.len() > 214 || matches!(name, "node_modules" | "favicon.ico") {
        return false;
    }
    if let Some(name) = name.strip_prefix('@') {
        name.split_once('/')
            .is_some_and(|(scope, name)| simple(scope) && simple(name))
    } else {
        simple(name)
    }
}

// Limit native handling to simple web URLs. Node validates and normalizes other
// forms (including IPv6 hosts and email addresses) in normalize-package-data.
fn plain_web_url(value: &str) -> bool {
    let Some(rest) = value
        .strip_prefix("https://")
        .or_else(|| value.strip_prefix("http://"))
    else {
        return false;
    };
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    !host.is_empty()
        && value.is_ascii()
        && host
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'-'))
}

// read-pkg normalizes much more than the version. Delegate nonstandard manifests
// so its validation errors and loose-semver rules keep their original behavior.
fn version_of(raw: &[u8]) -> Result<String, HandBack> {
    let object: Value = serde_json::from_slice(raw).map_err(|_| HandBack)?;
    let fields = object.as_object().ok_or(HandBack)?;
    for (key, value) in fields {
        let supported = match key.as_str() {
            "name" => value.as_str().is_some_and(safe_name),
            "version" | "description" | "license" | "author" | "type" | "main" | "module"
            | "types" | "packageManager" => value.is_string(),
            "private" => value.is_boolean(),
            "scripts"
            | "dependencies"
            | "devDependencies"
            | "peerDependencies"
            | "optionalDependencies"
            | "engines" => value
                .as_object()
                .is_some_and(|o| o.values().all(Value::is_string)),
            "workspaces" | "files" | "keywords" => value
                .as_array()
                .is_some_and(|a| a.iter().all(Value::is_string)),
            "release" | "exports" | "rustify" | "lint-staged" => true,
            "homepage" => value.as_str().is_some_and(plain_web_url),
            "bugs" => {
                value.as_str().is_some_and(plain_web_url)
                    || value.as_object().is_some_and(|o| {
                        o.len() == 1
                            && o.get("url")
                                .and_then(Value::as_str)
                                .is_some_and(plain_web_url)
                    })
            }
            "repository" => {
                value.is_string()
                    || value
                        .as_object()
                        .is_some_and(|o| o.values().all(Value::is_string))
            }
            _ => false,
        };
        if !supported {
            return Err(HandBack);
        }
    }
    let version = fields
        .get("version")
        .and_then(Value::as_str)
        .ok_or(HandBack)?;
    let parsed = semver::Version::parse(version).map_err(|_| HandBack)?;
    const MAX_SAFE: u64 = (1 << 53) - 1;
    if !parsed.build.is_empty()
        || version.len() > 256
        || [parsed.major, parsed.minor, parsed.patch]
            .iter()
            .any(|n| *n > MAX_SAFE)
    {
        return Err(HandBack);
    }
    // The raw JSON may contain escaped digits. Return the parsed value rather
    // than trying to locate its spelling in the input.
    Ok(version.to_owned())
}

fn lookup(cwd: &Path) -> Result<String, HandBack> {
    for parent in cwd.ancestors() {
        let path = parent.join("package.json");
        match fs::metadata(&path) {
            Ok(m) if m.is_file() => {
                let bytes = fs::read(path).map_err(|_| HandBack)?;
                return version_of(&bytes);
            }
            Ok(_) => continue,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(_) => return Err(HandBack),
        }
    }
    Err(HandBack)
}

fn main() {
    if env::var_os("MY_VERSION_NO_NATIVE").is_none() {
        if env::args_os()
            .skip(1)
            .eq([std::ffi::OsStr::new("--cli-version")])
        {
            let _ = writeln!(std::io::stdout().lock(), "{}", env!("CARGO_PKG_VERSION"));
            return;
        }
        if let Some(version) =
            js_fallback::attempt(|| lookup(&env::current_dir().map_err(|_| HandBack)?))
        {
            let _ = writeln!(std::io::stdout().lock(), "{version}");
            return;
        }
    }
    js_fallback::run("dist/cli.mjs")
}
