"""Apple builder identity shared by runner selection and compiled-product checks."""
VERSION = '27.3'
BUILD = '27C47'


def matches_xcode(output):
    return output.strip().splitlines() == [f'Xcode {VERSION}', f'Build version {BUILD}']


def matches_product(info, platform):
    return info.get('DTXcodeBuild') == BUILD and info.get('DTSDKName') == platform + VERSION
