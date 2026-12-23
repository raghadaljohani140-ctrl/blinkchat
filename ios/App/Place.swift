import CoreLocation

// The phone's position, asked for only when a page needs it
final class Place: NSObject, CLLocationManagerDelegate {
    private let m = CLLocationManager()
    private var waiting: [([String: Any]) -> Void] = []

    override init() {
        super.init()
        m.delegate = self
        m.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    }

    func ask(_ done: @escaping ([String: Any]) -> Void) {
        waiting.append(done)
        go()
    }

    private func go() {
        switch m.authorizationStatus {
        case .notDetermined: m.requestWhenInUseAuthorization()
        case .denied, .restricted: answer(["code": 1])
        default: m.requestLocation()
        }
    }

    private func answer(_ v: [String: Any]) {
        let w = waiting
        waiting = []
        w.forEach { $0(v) }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if !waiting.isEmpty && manager.authorizationStatus != .notDetermined { go() }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let l = locations.last else { return }
        answer(["lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "acc": max(0, l.horizontalAccuracy)])
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { answer(["code": 2]) }
}
