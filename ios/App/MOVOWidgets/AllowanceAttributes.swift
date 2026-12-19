import Foundation
import ActivityKit

@available(iOS 16.2, *)
struct MOVOAllowance: ActivityAttributes {
    typealias ContentState = MOVOSessionDisplay
    let reference: UUID
}
