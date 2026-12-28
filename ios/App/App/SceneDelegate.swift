import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var sensitiveSnapshotCover: UIView?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MainViewController()

        // Capacitor delivers cold links when the bridge first appears. Install
        // its one-shot observer before UIKit can present the root controller.
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        window?.makeKeyAndVisible()
    }

    // Opaque cover prevents personal finance data appearing in iOS app-switcher
    // snapshots, including while external authentication browsers are open.
    func sceneWillResignActive(_ scene: UIScene) {
        guard let window = window, sensitiveSnapshotCover == nil else { return }
        let cover = UIView(frame: window.bounds)
        cover.backgroundColor = .systemBackground
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.isOpaque = true
        cover.accessibilityViewIsModal = true
        let mark = UIImageView(image: UIImage(named: "MOVOLoadingMark"))
        mark.translatesAutoresizingMaskIntoConstraints = false
        mark.contentMode = .scaleAspectFit
        mark.isAccessibilityElement = true
        mark.accessibilityLabel = "MOVO"
        cover.addSubview(mark)
        NSLayoutConstraint.activate([
            mark.widthAnchor.constraint(equalToConstant: 92),
            mark.heightAnchor.constraint(equalToConstant: 80),
            mark.centerXAnchor.constraint(equalTo: cover.centerXAnchor),
            mark.centerYAnchor.constraint(equalTo: cover.centerYAnchor)
        ])
        window.addSubview(cover)
        sensitiveSnapshotCover = cover
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        sensitiveSnapshotCover?.removeFromSuperview()
        sensitiveSnapshotCover = nil
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
