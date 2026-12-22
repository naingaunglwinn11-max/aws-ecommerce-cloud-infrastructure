"""Offline release policy model. No cloud calls; no real signature verification."""
import hashlib, json, re

def digest(b): return hashlib.sha256(b).hexdigest()
def manifest_digest(m): return digest(json.dumps(m,sort_keys=True,separators=(',',':')).encode())
def provenance(m, artifact, sbom, config, evidence):
    fields={'revision','artifact','sbom','config','recipe','region','ami','owner','arch'}
    return (set(m)==fields and bool(re.fullmatch(r'[0-9a-f]{40}',m['revision'])) and bool(re.fullmatch(r'ami-[0-9a-f]{17}',m['ami'])) and m['arch'] in ('x86_64','arm64') and all(isinstance(m[k],str) and m[k] for k in ('region','owner','recipe')) and m['artifact']==digest(artifact) and m['sbom']==digest(sbom) and m['config']==digest(config) and all(evidence.get(k) is True for k in ('trusted_signature','scan_disposition','boot_test','pinned_recipe','scope_match')))
def promote(m, approval, context):
    if context.get('environment') not in ('development','staging'): return 'HOLD'
    if not all(context.get(k) is True for k in ('provenance','exclusive_lock','state_authorized','capacity','telemetry','alarm_ok','schema_compatible','handoffs','previous_known_good')): return 'HOLD'
    if context.get('active_refresh') is not False or context.get('controller')!='ASG': return 'HOLD'
    if context['environment']=='staging' and context.get('development_passed') is not True: return 'HOLD'
    if not all(type(context.get(k)) is int and context[k]>0 for k in ('previous_version','target_version')) or context['previous_version']==context['target_version']: return 'HOLD'
    if not isinstance(context.get('plan'),str) or not re.fullmatch(r'[0-9a-f]{64}',context['plan']): return 'HOLD'
    if not (approval.get('environment')==context['environment'] and approval.get('manifest')==manifest_digest(m) and approval.get('plan')==context['plan'] and approval.get('independent') is True and approval.get('current') is True): return 'HOLD'
    return 'SIMULATED_REFRESH_ELIGIBLE'
def ready(state, local): return 200 if state in ('MAINTENANCE','ACTIVE') and local is True else 503
def transaction(state, local, data, routing, authorization): return 'ELIGIBLE' if state=='ACTIVE' and all(v is True for v in (local,data,routing,authorization)) else 'DENY_503'
def recovery(failed, compatible, known_good, reconciled):
    if failed is not True: return 'OBSERVE'
    if known_good is not True: return 'FREEZE'
    if compatible is not True: return 'REVIEW_KNOWN_GOOD_REFRESH'
    return 'SIMULATED_RECOVERED' if reconciled is True else 'FREEZE_AND_VERIFY_ROLLBACK'
