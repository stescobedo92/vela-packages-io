import { ApiError } from './api-error';

/** Explains an error in the reader's words: what happened and, when possible, what to do next. */
export function describeError(error: ApiError): string {
  switch (error.code) {
    case 'offline':
      return $localize`The registry could not be reached. Check your connection and try again.`;
    case 'unexpected':
      return $localize`Something went wrong in this page. Reload it and try again.`;
    case 'unauthenticated':
      return $localize`Your session has ended. Sign in again to continue.`;
    case 'invalid_credentials':
      // With a field, the registry talks about the password that a signed-in person entered again.
      return Object.keys(error.fields).length
        ? $localize`The password is not correct.`
        : $localize`The user name or password is not correct.`;
    case 'password_required':
      return $localize`Enter your password: some time has passed since you signed in.`;
    case 'two_factor_required':
      return $localize`Enter the code from your authenticator app.`;
    case 'invalid_code':
      return $localize`That code is not valid. Codes change every 30 seconds; enter the current one.`;
    case 'registration_closed':
      return $localize`New accounts cannot be created on this registry. Ask its administrator for one.`;
    case 'handle_taken':
      return $localize`That user name is already in use. Choose another one.`;
    case 'account_unavailable':
      return (
        error.detail ??
        $localize`An account cannot be created with these details. If you already have one, sign in.`
      );
    case 'weak_password':
      return error.detail ?? $localize`Choose a longer or less common password.`;
    case 'not_owner':
      return $localize`This package id belongs to somebody else. Ask an owner to invite you, or rename your package.`;
    case 'prefix_reserved':
      return $localize`This id starts with a prefix reserved for another owner. Choose a different id.`;
    case 'name_too_similar':
      return $localize`This id is the same as the one of another package except for its dots, hyphens or underscores. Choose a different id.`;
    case 'scope':
      return $localize`This API key is not allowed to do that. Check its scopes and its package pattern.`;
    case 'version_exists':
      return $localize`This version was already published. Versions never change: raise the version in vela.toml, pack again and upload the new file.`;
    case 'last_owner':
      return $localize`A package needs at least one owner. Add another owner before removing this one.`;
    case 'too_large':
    case 'package_too_large':
      return $localize`The file is larger than this registry accepts.`;
    case 'rate_limited':
      return error.retryAfterSeconds
        ? $localize`Too many requests. Try again in ${error.retryAfterSeconds}:SECONDS: seconds.`
        : $localize`Too many requests. Wait a moment and try again.`;
    case 'csrf_rejected':
      return $localize`The registry did not recognise this site as its own. If you run it yourself, check that its public URL is the address you are using.`;
    case 'https_required':
      return $localize`This registry only accepts that over HTTPS.`;
    case 'unsupported':
      return $localize`This copy of the gallery is read-only.`;
    case 'server_error':
      return $localize`The registry had a problem and could not answer. Try again in a moment.`;
    case 'not_found':
      return error.detail ?? $localize`It does not exist, or it was removed.`;
    case 'forbidden':
      return error.detail ?? $localize`Your account is not allowed to do that.`;
    default:
      return error.detail ?? $localize`The registry did not accept the request.`;
  }
}
