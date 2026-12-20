import UIKit
import Capacitor
import AuthenticationServices

// Sign in with Apple for the friends list (profile panel). We request no scopes: no email and no name.
// Apple returns only a signed identity token with a stable, app-specific user id, which the game's server
// verifies and stores as a salted hash. Needs the "Sign in with Apple" capability (App.entitlements).
@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise)
    ]
    private var pending: CAPPluginCall?

    // Resolves { identityToken, authorizationCode, user }. Rejects with code "cancelled" when the player backs out.
    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.pending?.reject("Replaced by a new sign-in", "cancelled")
            self.pending = call
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = []
            // The app passes the SHA-256 of a one-time random value; Apple signs it into the token, and the server
            // checks it against the value itself, so a captured token can't be used to sign in again.
            if let nonce = call.getString("nonce"), !nonce.isEmpty { request.nonce = nonce }
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    // Resolves { state: "authorized" | "revoked" | "notFound" | "transferred" } for a user id from signIn.
    @objc func state(_ call: CAPPluginCall) {
        guard let user = call.getString("user"), !user.isEmpty else {
            call.resolve(["state": "notFound"])
            return
        }
        ASAuthorizationAppleIDProvider().getCredentialState(forUserID: user) { state, _ in
            let s: String
            switch state {
            case .authorized: s = "authorized"
            case .revoked: s = "revoked"
            case .transferred: s = "transferred"
            default: s = "notFound"
            }
            call.resolve(["state": s])
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = pending else { return }
        pending = nil
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = cred.identityToken, let token = String(data: tokenData, encoding: .utf8) else {
            call.reject("Apple returned no identity token", "failed")
            return
        }
        var out: [String: Any] = ["identityToken": token, "user": cred.user]
        if let codeData = cred.authorizationCode, let code = String(data: codeData, encoding: .utf8) {
            out["authorizationCode"] = code
        }
        call.resolve(out)
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = pending else { return }
        pending = nil
        if let e = error as? ASAuthorizationError, e.code == .canceled {
            call.reject("Cancelled", "cancelled")
        } else {
            call.reject(error.localizedDescription, "failed")
        }
    }
}
