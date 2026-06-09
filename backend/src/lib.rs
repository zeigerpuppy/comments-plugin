use extism_pdk::*;
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct ExecInput {
    action: String,
    #[serde(default)]
    payload: serde_json::Value,
    #[serde(default)]
    ctx: serde_json::Value,
}

#[derive(Serialize, Default)]
struct ExecOutput {
    ok: bool,
    data: Option<serde_json::Value>,
    effects: Vec<serde_json::Value>,
    error: Option<serde_json::Value>,
}

#[plugin_fn]
pub fn exec(input: Json<ExecInput>) -> FnResult<Json<ExecOutput>> {
    let req = input.0;
    let mut out = ExecOutput {
        ok: false,
        ..Default::default()
    };

    match req.action.as_str() {
        "comments.ping" => {
            out.ok = true;
            out.effects.push(serde_json::json!({
                "type": "showToast",
                "level": "success",
                "message": "Comments plugin is installed",
            }));
        }
        "comments.create_thread" => {
            if let Some(doc_id) = doc_id(&req.payload).or_else(|| doc_id(&req.ctx)) {
                let kind = req
                    .payload
                    .get("kind")
                    .and_then(|value| value.as_str())
                    .unwrap_or("comment-thread");
                let data = req
                    .payload
                    .get("data")
                    .cloned()
                    .unwrap_or_else(|| serde_json::json!({}));
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type": "createRecord",
                    "docId": doc_id,
                    "kind": kind,
                    "data": data,
                }));
            } else {
                out.error = Some(error("BAD_REQUEST", "docId required"));
            }
        }
        "comments.update_thread" => {
            if let Some(record_id) = req.payload.get("id").and_then(|value| value.as_str()) {
                let patch = req
                    .payload
                    .get("patch")
                    .cloned()
                    .unwrap_or_else(|| serde_json::json!({}));
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type": "updateRecord",
                    "recordId": record_id,
                    "patch": patch,
                }));
            } else {
                out.error = Some(error("BAD_REQUEST", "record id required"));
            }
        }
        "comments.add_reply" => {
            if let Some(record_id) = req.payload.get("id").and_then(|value| value.as_str()) {
                let comment = req
                    .payload
                    .get("comment")
                    .cloned()
                    .unwrap_or(serde_json::Value::Null);
                let updated_at = req
                    .payload
                    .get("updatedAt")
                    .cloned()
                    .unwrap_or_else(|| serde_json::json!(""));
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type": "appendRecordArrayItem",
                    "recordId": record_id,
                    "field": "comments",
                    "item": comment,
                    "patch": {
                        "updatedAt": updated_at,
                    },
                }));
            } else {
                out.error = Some(error("BAD_REQUEST", "record id required"));
            }
        }
        "comments.save_settings" => {
            if let Some(doc_id) = doc_id(&req.payload).or_else(|| doc_id(&req.ctx)) {
                if let Some(key) = req.payload.get("key").and_then(|value| value.as_str()) {
                    let value = req
                        .payload
                        .get("value")
                        .cloned()
                        .unwrap_or(serde_json::Value::Null);
                    out.ok = true;
                    out.effects.push(serde_json::json!({
                        "type": "putKv",
                        "docId": doc_id,
                        "key": key,
                        "value": value,
                    }));
                } else {
                    out.error = Some(error("BAD_REQUEST", "settings key required"));
                }
            } else {
                out.error = Some(error("BAD_REQUEST", "docId required"));
            }
        }
        _ => {
            out.error = Some(serde_json::json!({
                "code": "UNKNOWN_ACTION",
                "message": "Unsupported comments plugin action",
            }));
        }
    }

    Ok(Json(out))
}

fn doc_id(value: &serde_json::Value) -> Option<&str> {
    value
        .get("docId")
        .or_else(|| value.get("doc_id"))
        .and_then(|item| item.as_str())
        .or_else(|| {
            value
                .get("doc")
                .and_then(|doc| doc.get("id"))
                .and_then(|item| item.as_str())
        })
}

fn error(code: &str, message: &str) -> serde_json::Value {
    serde_json::json!({
        "code": code,
        "message": message,
    })
}
