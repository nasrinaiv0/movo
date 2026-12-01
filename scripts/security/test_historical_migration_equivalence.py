import unittest
from historical_migration_equivalence import tokens

class SchemaComparison(unittest.TestCase):
    def test_dump_order_and_random_keys(self):
        a = '\\restrict abc\nCREATE TABLE t (a text); -- comment\nGRANT SELECT ON t TO r;\n\\unrestrict abc\n'
        b = '\\restrict xyz\nGRANT SELECT ON t TO r;\nCREATE TABLE t(a text);\n\\unrestrict xyz\n'
        self.assertEqual(tokens(a), tokens(b))
    def test_quoted_data_and_acl_preserved(self):
        self.assertNotEqual(tokens("COMMENT ON TABLE t IS 'x y';"), tokens("COMMENT ON TABLE t IS 'xy';"))
        self.assertNotEqual(tokens('GRANT SELECT ON t TO r;'), tokens('GRANT UPDATE ON t TO r;'))
    def test_function_body_formatting_only(self):
        a = "CREATE FUNCTION f() RETURNS text LANGUAGE plpgsql AS $one$ BEGIN RETURN 'a b'; END; $one$;"
        b = "CREATE FUNCTION f() RETURNS text LANGUAGE plpgsql AS $two$ BEGIN\n -- comment\n RETURN 'a b'; END;$two$;"
        self.assertEqual(tokens(a), tokens(b))
        self.assertNotEqual(tokens(a), tokens(b.replace("'a b'", "'ab'")))
    def test_nested_literal_preserved(self):
        a = 'CREATE FUNCTION f() RETURNS text LANGUAGE sql AS $outer$ SELECT $inner$a b$inner$; $outer$;'
        self.assertNotEqual(tokens(a), tokens(a.replace('a b', 'ab')))
    def test_fail_closed_invalid_dump(self):
        for value in ('CREATE TABLE t(a text)', 'SELECT $x$not closed;', '\\connect prod\n', '/* unclosed'):
            with self.assertRaises(ValueError): tokens(value)

if __name__ == '__main__':
    unittest.main()
